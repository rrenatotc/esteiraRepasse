-- 1.4.0: lote de procurações para o despachante pelo WhatsApp.
-- 1) Contatos do processo (despachante e diretoria), editados pelo repasse.
-- 2) Mensagem com arquivo: a Esteira sobe o arquivo num bucket privado e a
--    mensagem aponta para ele; o n8n gera um link temporário e envia.
-- 3) enviar_lote_procuracoes: uma mensagem com a lista, um arquivo por carro,
--    e todos os processos passam para "Procuração enviada".

create table public.contatos_processo (
  chave text primary key check (chave in ('despachante', 'diretoria')),
  nome text not null default '',
  telefone text,
  whatsapp text generated always as (public.normalizar_whatsapp(telefone)) stored,
  updated_at timestamptz not null default now()
);
insert into public.contatos_processo (chave) values ('despachante'), ('diretoria');

create trigger trg_contatos_processo_updated_at
  before update on public.contatos_processo
  for each row execute function public.set_updated_at();

alter table public.contatos_processo enable row level security;
revoke all on public.contatos_processo from anon, authenticated;
grant select on public.contatos_processo to authenticated;
grant update (nome, telefone) on public.contatos_processo to authenticated;

create policy contatos_processo_select on public.contatos_processo
  for select to authenticated
  using (public.papel_atual() in ('repasse', 'gestor'));

create policy contatos_processo_update on public.contatos_processo
  for update to authenticated
  using (public.papel_atual() = 'repasse')
  with check (public.papel_atual() = 'repasse');

-- Arquivo da mensagem ---------------------------------------------------
alter table public.whatsapp_mensagens
  add column midia_caminho text,   -- caminho no bucket whatsapp-midia
  add column midia_nome text;      -- nome que o destinatário vê

-- O n8n precisa saber se a mensagem tem arquivo: muda o retorno da função.
drop function public.whatsapp_pegar_pendentes(int);

create function public.whatsapp_pegar_pendentes(p_limite int default 20)
returns table (id uuid, whatsapp text, texto text, midia_caminho text, midia_nome text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  update public.whatsapp_mensagens m
  set status = 'pendente'
  where m.status = 'enviando' and m.enviada_em < now() - interval '5 minutes';

  return query
  with prox as (
    select m.id
    from public.whatsapp_mensagens m
    where m.status = 'pendente' and m.direcao = 'saida'
    order by m.created_at, m.id
    limit greatest(1, least(p_limite, 50))
    for update skip locked
  )
  update public.whatsapp_mensagens m
  set status = 'enviando', enviada_em = now(), tentativas = m.tentativas + 1
  from prox, public.whatsapp_conversas c
  where m.id = prox.id and c.id = m.conversa_id
  returning m.id, c.whatsapp, m.texto, m.midia_caminho, m.midia_nome;
end;
$$;

revoke execute on function public.whatsapp_pegar_pendentes(int) from public, anon, authenticated;
grant execute on function public.whatsapp_pegar_pendentes(int) to service_role;

-- Lote ------------------------------------------------------------------
-- p_itens: [{ "demanda_id": uuid, "caminho": text|null, "nome": text|null }].
-- p_enviar = false só marca as etapas (procurações entregues de outro jeito).
create or replace function public.enviar_lote_procuracoes(p_itens jsonb, p_enviar boolean default true)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_contato public.contatos_processo;
  v_conversa uuid;
  v_lista text := '';
  v_total int := 0;
  item record;
  d public.demandas;
  v_lojista text;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse envia o lote ao despachante.' using errcode = '42501';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Nenhum processo no lote.' using errcode = '23502';
  end if;

  if p_enviar then
    select * into v_contato from public.contatos_processo where chave = 'despachante';
    if v_contato.whatsapp is null then
      raise exception 'Cadastre o WhatsApp do despachante em Ajustes.' using errcode = '23502';
    end if;
    v_conversa := public.whatsapp_conversa_do_numero(v_contato.whatsapp, nullif(btrim(v_contato.nome), ''));
  end if;

  -- Primeiro confere tudo; só depois grava, para o lote sair inteiro ou não sair.
  for item in
    select (x ->> 'demanda_id')::uuid as demanda_id, nullif(x ->> 'caminho', '') as caminho, nullif(x ->> 'nome', '') as nome
    from jsonb_array_elements(p_itens) x
  loop
    select * into d from public.demandas where id = item.demanda_id for update;
    if not found then
      raise exception 'Demanda não encontrada.' using errcode = 'P0002';
    end if;
    if d.etapa_documento is distinct from 'requerimento_entregue' then
      raise exception 'A demanda % não está esperando a procuração (está em "%").',
        public.codigo_demanda(d.codigo), coalesce(public.rotulo_etapa(d.etapa_documento), 'sem etapa')
        using errcode = 'P0001';
    end if;
    select coalesce(nullif(btrim(l.nome_fantasia), ''), l.razao_social) into v_lojista
    from public.lojistas l where l.id = d.lojista_id;
    v_lista := v_lista || format(E'\n• %s · %s%s', d.placa, v_lojista,
      case when item.caminho is null then ' (sem arquivo)' else '' end);
    v_total := v_total + 1;
  end loop;

  if p_enviar then
    insert into public.whatsapp_mensagens (conversa_id, direcao, tipo, texto, autor_id)
    values (
      v_conversa, 'saida', 'texto',
      format(E'Procurações dos requerimentos entregues (%s):%s', v_total, v_lista),
      v_uid
    );
  end if;

  for item in
    select (x ->> 'demanda_id')::uuid as demanda_id, nullif(x ->> 'caminho', '') as caminho, nullif(x ->> 'nome', '') as nome
    from jsonb_array_elements(p_itens) x
  loop
    select * into d from public.demandas where id = item.demanda_id;
    if p_enviar and item.caminho is not null then
      if item.caminho !~ '^procuracoes/[0-9a-f-]{36}/[^/]+$' then
        raise exception 'Arquivo do lote inválido.' using errcode = '22023';
      end if;
      insert into public.whatsapp_mensagens (conversa_id, demanda_id, direcao, tipo, texto, autor_id, midia_caminho, midia_nome)
      values (
        v_conversa, d.id, 'saida', 'midia',
        format('Procuração %s', d.placa),
        v_uid, item.caminho, coalesce(item.nome, format('Procuração %s.pdf', d.placa))
      );
    end if;
    perform public.avancar_etapa(d.id, 'procuracao_enviada',
      case when p_enviar then 'Lote enviado ao despachante pelo WhatsApp' else 'Lote marcado como enviado' end);
  end loop;

  return v_total;
end;
$$;

revoke execute on function public.enviar_lote_procuracoes(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.enviar_lote_procuracoes(jsonb, boolean) to authenticated;

-- Bucket dos arquivos (só existe no Supabase de verdade; o banco de teste não tem storage).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('whatsapp-midia', 'whatsapp-midia', false, 16 * 1024 * 1024)
    on conflict (id) do nothing;

    execute $p$
      create policy whatsapp_midia_repasse_insert on storage.objects
        for insert to authenticated
        with check (bucket_id = 'whatsapp-midia' and public.papel_atual() = 'repasse')
    $p$;
    execute $p$
      create policy whatsapp_midia_repasse_select on storage.objects
        for select to authenticated
        using (bucket_id = 'whatsapp-midia' and public.papel_atual() = 'repasse')
    $p$;
  end if;
end;
$$;
