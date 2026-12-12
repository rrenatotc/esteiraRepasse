-- 1.6.0: papel "documentos" (Roberta) e fluxo único de documentos.
--
-- 1) Papel novo. No banco ele tem as mesmas permissões do repasse:
--    papel_atual() devolve 'repasse' para quem é 'documentos'. Só a interface
--    (que lê perfis.papel) mostra abas diferentes.
alter type public.papel_usuario add value if not exists 'documentos';

create or replace function public.papel_atual()
returns public.papel_usuario
language sql
stable
security definer
set search_path = ''
as $$
  select case when p.papel::text = 'documentos' then 'repasse'::public.papel_usuario else p.papel end
  from public.perfis p
  where p.id = auth.uid() and p.ativo
$$;

-- 2) Fluxo único, sem digital/DUT verde:
--    A preparar → Com o lojista → Assinado → Diretoria/cartório → Entregue.
create or replace function public.etapas_do_documento(p public.documento_veiculo)
returns public.etapa_documento[]
language sql
immutable
set search_path = ''
as $$
  select array['a_preparar', 'com_lojista', 'assinada', 'com_jorge', 'entregue']::public.etapa_documento[]
$$;

create or replace function public.rotulo_etapa(p public.etapa_documento)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p
    when 'a_preparar' then 'A preparar'
    when 'com_lojista' then 'Com o lojista'
    when 'assinada' then 'Assinado'
    when 'com_jorge' then 'Diretoria/cartório'
    when 'entregue' then 'Entregue'
    when 'requerimento_entregue' then 'A preparar'
    when 'procuracao_enviada' then 'A preparar'
    when 'atpv_emitida' then 'A preparar'
    when 'acordo_com_lojista' then 'Com o lojista'
    when 'acordo_assinado' then 'Assinado'
    when 'cartorio' then 'Diretoria/cartório'
    when 'devolvida' then 'Diretoria/cartório'
  end
$$;

-- Processos em etapas antigas vão para a equivalente (mantém a data).
update public.demandas set etapa_documento = case etapa_documento
    when 'requerimento_entregue' then 'a_preparar'
    when 'procuracao_enviada' then 'a_preparar'
    when 'atpv_emitida' then 'a_preparar'
    when 'acordo_com_lojista' then 'com_lojista'
    when 'acordo_assinado' then 'assinada'
    when 'cartorio' then 'com_jorge'
    when 'devolvida' then 'com_jorge'
  end::public.etapa_documento
where etapa_documento in ('requerimento_entregue', 'procuracao_enviada', 'atpv_emitida',
  'acordo_com_lojista', 'acordo_assinado', 'cartorio', 'devolvida');

-- Única porta para mudar a etapa. Avança um passo; voltar exige o motivo.
create or replace function public.avancar_etapa(p_demanda uuid, p_para public.etapa_documento, p_comentario text default null)
returns public.demandas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_comentario text := nullif(btrim(p_comentario), '');
  v_seq public.etapa_documento[] := public.etapas_do_documento(null);
  v_de public.etapa_documento;
  v_pos_de int;
  v_pos_para int;
  d public.demandas;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse muda a etapa dos documentos.' using errcode = '42501';
  end if;
  select * into d from public.demandas where id = p_demanda for update;
  if not found then
    raise exception 'Demanda não encontrada.' using errcode = 'P0002';
  end if;
  if d.etapa_documento is null then
    raise exception 'A demanda % ainda não foi faturada.', public.codigo_demanda(d.codigo) using errcode = 'P0001';
  end if;
  v_de := d.etapa_documento;
  v_pos_de := array_position(v_seq, v_de);
  v_pos_para := array_position(v_seq, p_para);
  if v_pos_para is null or v_pos_de is null then
    raise exception 'A etapa "%" não existe.', public.rotulo_etapa(p_para) using errcode = 'P0001';
  end if;
  if v_de = 'entregue' then
    raise exception 'O processo já foi entregue.' using errcode = 'P0001';
  end if;
  if v_pos_para = v_pos_de then
    return d;
  end if;
  if v_pos_para > v_pos_de + 1 then
    raise exception 'Não dá para pular de "%" para "%".', public.rotulo_etapa(v_de), public.rotulo_etapa(p_para)
      using errcode = 'P0001';
  end if;
  if v_pos_para < v_pos_de and v_comentario is null then
    raise exception 'Informe o motivo para voltar a etapa.' using errcode = '23502';
  end if;

  update public.demandas set etapa_documento = p_para, etapa_desde = now() where id = p_demanda returning * into d;
  insert into public.demanda_etapas (demanda_id, de_etapa, para_etapa, autor_id, comentario)
  values (p_demanda, v_de, p_para, v_uid, v_comentario);

  if p_para = 'entregue' and d.status = 'faturada' then
    d := public.avancar_status(p_demanda, 'concluida');
  end if;
  return d;
end;
$$;
