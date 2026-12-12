-- 1.5.0: grupo "Tarefas" do WhatsApp dentro da Esteira.
-- 1) Conversas de grupo: o n8n grava as mensagens do grupo configurado, com
--    quem mandou. Os PDFs vão para o bucket whatsapp-midia.
-- 2) O app do repasse pega os PDFs ainda não processados, joga na _Entrada e
--    o fluxo de documentos já existente arquiva (ATPV avança a etapa).

alter table public.whatsapp_conversas drop constraint whatsapp_conversas_whatsapp_check;
alter table public.whatsapp_conversas
  add column grupo boolean not null default false,
  add constraint whatsapp_conversas_whatsapp_check check (
    (not grupo and whatsapp ~ '^55\d{10,11}$') or (grupo and whatsapp ~ '^[0-9-]{10,40}@g\.us$')
  );

alter table public.whatsapp_mensagens
  add column autor_nome text,                     -- quem mandou, nas mensagens de grupo
  add column processada_em timestamptz;           -- PDF do grupo já passou pela _Entrada

create index ix_whatsapp_mensagens_midia_pendente on public.whatsapp_mensagens (created_at)
  where midia_caminho is not null and processada_em is null and direcao = 'entrada';

-- Mensagem do grupo (n8n). Idempotente pelo wa_id.
create or replace function public.whatsapp_receber_grupo(
  p_grupo text,
  p_nome_grupo text,
  p_autor text,
  p_texto text,
  p_wa_id text,
  p_tipo text default 'texto',
  p_quando timestamptz default null,
  p_midia_caminho text default null,
  p_midia_nome text default null,
  p_saida boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversa uuid;
  v_id uuid;
begin
  if p_grupo !~ '^[0-9-]{10,40}@g\.us$' or exists (select 1 from public.whatsapp_mensagens where wa_id = p_wa_id) then
    return null;
  end if;
  insert into public.whatsapp_conversas (whatsapp, nome, grupo)
  values (p_grupo, nullif(btrim(p_nome_grupo), ''), true)
  on conflict (whatsapp) do update set nome = coalesce(excluded.nome, public.whatsapp_conversas.nome)
  returning id into v_conversa;

  insert into public.whatsapp_mensagens (
    conversa_id, direcao, tipo, texto, status, wa_id, created_at, autor_nome, midia_caminho, midia_nome
  ) values (
    v_conversa,
    case when p_saida then 'saida' else 'entrada' end,
    case when p_tipo in ('texto', 'midia') then p_tipo else 'texto' end,
    coalesce(p_texto, ''),
    case when p_saida then 'enviada' else 'recebida' end,
    p_wa_id,
    coalesce(p_quando, now()),
    nullif(btrim(p_autor), ''),
    nullif(p_midia_caminho, ''),
    nullif(p_midia_nome, '')
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- PDFs do grupo esperando ir para a _Entrada (app do repasse).
create or replace function public.midias_grupo_pendentes()
returns table (id uuid, midia_caminho text, midia_nome text, autor_nome text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.midia_caminho, m.midia_nome, m.autor_nome, m.created_at
  from public.whatsapp_mensagens m
  join public.whatsapp_conversas c on c.id = m.conversa_id and c.grupo
  where public.papel_atual() = 'repasse'
    and m.direcao = 'entrada' and m.midia_caminho is not null and m.processada_em is null
    and m.created_at > now() - interval '30 days'
  order by m.created_at
  limit 20
$$;

create or replace function public.marcar_midia_processada(p_mensagem uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse processa os arquivos do grupo.' using errcode = '42501';
  end if;
  update public.whatsapp_mensagens set processada_em = now() where id = p_mensagem and processada_em is null;
end;
$$;

-- ATPV registrada: o processo digital avança até "ATPV emitida".
do $$
declare
  v_def text := pg_get_functiondef('public.registrar_documento(uuid, text, text, date, text, jsonb)'::regprocedure);
  v_novo text;
begin
  v_novo := replace(
    v_def,
    $old$  -- Mesmo documento de novo (arquivo salvo duas vezes): atualiza o registro.$old$,
    $new$  if p_tipo = 'atpv' and d.documento_veiculo = 'digital' then
    if d.etapa_documento = 'requerimento_entregue' then
      perform public.avancar_etapa(p_demanda, 'procuracao_enviada', 'ATPV recebida');
      d.etapa_documento := 'procuracao_enviada';
    end if;
    if d.etapa_documento = 'procuracao_enviada' then
      perform public.avancar_etapa(p_demanda, 'atpv_emitida', 'ATPV recebida');
    end if;
  end if;

  -- Mesmo documento de novo (arquivo salvo duas vezes): atualiza o registro.$new$
  );
  if v_novo = v_def then
    raise exception 'Não foi possível atualizar registrar_documento';
  end if;
  execute v_novo;
end;
$$;

revoke execute on function
  public.whatsapp_receber_grupo(text, text, text, text, text, text, timestamptz, text, text, boolean),
  public.midias_grupo_pendentes(),
  public.marcar_midia_processada(uuid)
from public, anon, authenticated;
grant execute on function public.whatsapp_receber_grupo(text, text, text, text, text, text, timestamptz, text, text, boolean) to service_role;
grant execute on function public.midias_grupo_pendentes(), public.marcar_midia_processada(uuid) to authenticated;
