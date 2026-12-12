-- 1.8.0: fluxo da Roberta.
--   A preparar → Aguardando despachante/cartório → Finalizados → Entregue (concluída).
-- O tipo do carro decide o caminho: documento digital vai ao despachante
-- (requerimento → ATPV-e); DUT físico vai ao cartório (acordo → DUT pronto).

create or replace function public.etapas_do_documento(p public.documento_veiculo)
returns public.etapa_documento[]
language sql
immutable
set search_path = ''
as $$
  select array['a_preparar', 'aguardando', 'finalizado', 'entregue']::public.etapa_documento[]
$$;

create or replace function public.rotulo_etapa(p public.etapa_documento)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p
    when 'a_preparar' then 'A preparar'
    when 'aguardando' then 'Aguardando despachante/cartório'
    when 'finalizado' then 'Finalizado'
    when 'entregue' then 'Concluído'
    when 'com_lojista' then 'Aguardando despachante/cartório'
    when 'assinada' then 'Aguardando despachante/cartório'
    when 'com_jorge' then 'Aguardando despachante/cartório'
    when 'requerimento_entregue' then 'A preparar'
    when 'procuracao_enviada' then 'A preparar'
    when 'atpv_emitida' then 'A preparar'
    when 'acordo_com_lojista' then 'Aguardando despachante/cartório'
    when 'acordo_assinado' then 'Aguardando despachante/cartório'
    when 'cartorio' then 'Aguardando despachante/cartório'
    when 'devolvida' then 'Aguardando despachante/cartório'
  end
$$;

-- Processos que já saíram de "A preparar" passam a aguardar (mantém a data).
update public.demandas set etapa_documento = 'aguardando'
where etapa_documento in ('com_lojista', 'assinada', 'com_jorge', 'acordo_com_lojista',
  'acordo_assinado', 'cartorio', 'devolvida');
update public.demandas set etapa_documento = 'a_preparar'
where etapa_documento in ('requerimento_entregue', 'procuracao_enviada', 'atpv_emitida');

-- Tipo do carro: pode ser definido em qualquer etapa se ainda estiver vazio
-- (processos antigos que já estavam aguardando); trocar continua só em A preparar.
create or replace function public.definir_documento_veiculo(p_demanda uuid, p_tipo public.documento_veiculo)
returns public.demandas
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.demandas;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse define o tipo de documento.' using errcode = '42501';
  end if;
  select * into d from public.demandas where id = p_demanda for update;
  if not found then
    raise exception 'Demanda não encontrada.' using errcode = 'P0002';
  end if;
  if d.etapa_documento is not null and d.etapa_documento <> 'a_preparar'
     and d.documento_veiculo is not null and d.documento_veiculo <> p_tipo then
    raise exception 'O processo já está em "%". Volte para "A preparar" antes de trocar o tipo de documento.',
      public.rotulo_etapa(d.etapa_documento) using errcode = 'P0001';
  end if;
  update public.demandas set documento_veiculo = p_tipo where id = p_demanda returning * into d;
  update public.veiculos set documento_veiculo = p_tipo where id = d.veiculo_id;
  return d;
end;
$$;

-- Observação do processo (o que travou). Uma só, a mais recente; o histórico
-- fica em demanda_etapas.
alter table public.demandas
  add column observacao_documento text,
  add column observacao_em timestamptz,
  add column observacao_autor uuid references public.perfis;

create or replace function public.anotar_processo(p_demanda uuid, p_texto text)
returns public.demandas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := nullif(btrim(p_texto), '');
  d public.demandas;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse anota o processo.' using errcode = '42501';
  end if;
  select * into d from public.demandas where id = p_demanda for update;
  if not found then
    raise exception 'Demanda não encontrada.' using errcode = 'P0002';
  end if;
  if d.etapa_documento is null then
    raise exception 'A demanda % ainda não foi faturada.', public.codigo_demanda(d.codigo) using errcode = 'P0001';
  end if;
  if v_texto is not distinct from d.observacao_documento then
    return d;
  end if;
  update public.demandas
  set observacao_documento = v_texto,
      observacao_em = case when v_texto is null then null else now() end,
      observacao_autor = case when v_texto is null then null else v_uid end
  where id = p_demanda
  returning * into d;
  insert into public.demanda_etapas (demanda_id, de_etapa, para_etapa, autor_id, comentario)
  values (p_demanda, d.etapa_documento, d.etapa_documento, v_uid,
    coalesce('Observação: ' || v_texto, 'Observação resolvida'));
  return d;
end;
$$;

-- Ao concluir, a observação perde o sentido.
create or replace function public.demandas_limpar_observacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.etapa_documento = 'entregue' and old.etapa_documento is distinct from 'entregue' then
    new.observacao_documento := null;
    new.observacao_em := null;
    new.observacao_autor := null;
  end if;
  return new;
end;
$$;

create trigger trg_demandas_limpar_observacao
  before update of etapa_documento on public.demandas
  for each row execute function public.demandas_limpar_observacao();

-- registrar_documento:
--   requerimento/acordo gerado → define o tipo do carro (digital / DUT físico);
--   ATPV registrada → o carro vai sozinho para Finalizados.
do $$
declare
  v_def text := pg_get_functiondef('public.registrar_documento(uuid, text, text, date, text, jsonb)'::regprocedure);
  v_novo text;
begin
  v_novo := replace(
    v_def,
    $old$  -- Mesmo documento de novo (arquivo salvo duas vezes): atualiza o registro.$old$,
    $new$  if p_tipo in ('requerimento', 'acordo') and d.etapa_documento = 'a_preparar' then
    d.documento_veiculo := case p_tipo when 'requerimento' then 'digital' else 'dut_verde' end::public.documento_veiculo;
    update public.demandas set documento_veiculo = d.documento_veiculo where id = p_demanda;
    update public.veiculos set documento_veiculo = d.documento_veiculo where id = d.veiculo_id;
  end if;

  if p_tipo = 'atpv' and d.etapa_documento in ('a_preparar', 'aguardando') then
    if d.documento_veiculo is null then
      update public.demandas set documento_veiculo = 'digital' where id = p_demanda;
      update public.veiculos set documento_veiculo = 'digital' where id = d.veiculo_id;
    end if;
    if d.etapa_documento = 'a_preparar' then
      perform public.avancar_etapa(p_demanda, 'aguardando', 'ATPV-e recebida automaticamente');
    end if;
    perform public.avancar_etapa(p_demanda, 'finalizado', 'ATPV-e recebida automaticamente');
  end if;

  -- Mesmo documento de novo (arquivo salvo duas vezes): atualiza o registro.$new$
  );
  if v_novo = v_def then
    raise exception 'Não foi possível atualizar registrar_documento';
  end if;
  execute v_novo;
end;
$$;

-- Consulta por placa de quem está logado: o mesmo da pública, mais o
-- comprador e a observação. A pública (sem login) continua sem nomes.
create or replace function public.consultar_placa_interna(p_placa text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if public.papel_atual() is null then
    raise exception 'Sessão expirada ou usuário inativo. Entre novamente.' using errcode = '42501';
  end if;
  v_res := public.consultar_placa_publica(p_placa);
  if v_res is null then
    return null;
  end if;
  select v_res || jsonb_build_object(
      'etapa_desde', d.etapa_desde,
      'observacao', d.observacao_documento,
      'observacao_em', d.observacao_em,
      'comprador', jsonb_build_object(
        'razao_social', lj.razao_social,
        'nome_fantasia', lj.nome_fantasia,
        'documento', lj.documento,
        'tipo', lj.tipo,
        'whatsapp', lj.whatsapp
      )
    )
  into v_res
  from public.demandas d
  join public.lojistas lj on lj.id = d.lojista_id
  where d.placa_busca = public.placa_para_mercosul(p_placa)
  order by d.created_at desc
  limit 1;
  return v_res;
end;
$$;

revoke execute on function public.anotar_processo(uuid, text) from public, anon;
revoke execute on function public.consultar_placa_interna(text) from public, anon;
grant execute on function public.anotar_processo(uuid, text) to authenticated;
grant execute on function public.consultar_placa_interna(text) to authenticated;
