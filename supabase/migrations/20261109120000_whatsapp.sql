-- 1.4.0: WhatsApp na Esteira.
-- 1) lojistas.whatsapp: número normalizado (55 + DDD + número), derivado do telefone.
-- 2) demandas.data_liberacao: emissão da proposta + 6 dias corridos.
-- 3) Conversas e mensagens do WhatsApp. A Esteira grava mensagens de saída
--    como 'pendente'; o n8n (PC da loja) envia pelo Evolution e grava o status.
--    Mensagens recebidas entram pelo n8n via whatsapp_receber().
-- 4) Ao emitir a proposta, o aviso de prazo é criado sozinho.
-- 5) registrar_venda exige lojista com WhatsApp.

-- Número ----------------------------------------------------------------
-- Aceita com ou sem máscara, com ou sem 55, com ou sem 0 de operadora.
-- Celular antigo de 8 dígitos (começando com 6–9) ganha o 9. Devolve null se
-- não for um número brasileiro válido.
create or replace function public.normalizar_whatsapp(p text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
  ddd int;
  n text;
begin
  d := ltrim(d, '0');
  if length(d) in (12, 13) and left(d, 2) = '55' then
    d := substr(d, 3);
  end if;
  if length(d) not in (10, 11) then
    return null;
  end if;
  ddd := left(d, 2)::int;
  if ddd < 11 or ddd > 99 or ddd % 10 = 0 then
    return null;
  end if;
  n := substr(d, 3);
  if length(n) = 9 and left(n, 1) <> '9' then
    return null;
  end if;
  if length(n) = 8 and left(n, 1) in ('6', '7', '8', '9') then
    n := '9' || n;
  end if;
  if length(n) = 8 and left(n, 1) in ('0', '1') then
    return null;
  end if;
  return '55' || left(d, 2) || n;
end;
$$;

alter table public.lojistas
  add column whatsapp text generated always as (public.normalizar_whatsapp(telefone)) stored;
create index ix_lojistas_whatsapp on public.lojistas (whatsapp);

-- Qualquer usuário ativo completa o telefone de um lojista (a policy de
-- update de lojistas é só do repasse). Não apaga um número já existente.
create or replace function public.definir_telefone_lojista(p_lojista uuid, p_telefone text)
returns public.lojistas
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.lojistas;
begin
  if public.papel_atual() is null then
    raise exception 'Sessão expirada ou usuário inativo. Entre novamente.' using errcode = '42501';
  end if;
  if public.normalizar_whatsapp(p_telefone) is null then
    raise exception 'WhatsApp inválido. Use DDD + número, ex.: (11) 98765-4321.' using errcode = '22023';
  end if;
  update public.lojistas set telefone = btrim(p_telefone) where id = p_lojista returning * into l;
  if not found then
    raise exception 'Lojista não encontrado.' using errcode = 'P0002';
  end if;
  return l;
end;
$$;

-- Prazo -----------------------------------------------------------------
alter table public.demandas
  add column data_liberacao date generated always as (data_emissao_proposta + 6) stored;

-- Tabelas ---------------------------------------------------------------
create table public.whatsapp_conversas (
  id uuid primary key default gen_random_uuid(),
  whatsapp text not null unique check (whatsapp ~ '^55\d{10,11}$'),
  lojista_id uuid references public.lojistas,
  nome text,                                   -- nome do contato no WhatsApp
  ultima_mensagem text,
  ultima_mensagem_em timestamptz,
  nao_lidas int not null default 0,
  created_at timestamptz not null default now()
);
create index ix_whatsapp_conversas_ultima on public.whatsapp_conversas (ultima_mensagem_em desc nulls last);
create index ix_whatsapp_conversas_lojista on public.whatsapp_conversas (lojista_id);

create table public.whatsapp_mensagens (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid references public.whatsapp_conversas,   -- nulo: lojista sem WhatsApp
  demanda_id uuid references public.demandas,
  lojista_id uuid references public.lojistas,
  direcao text not null check (direcao in ('entrada', 'saida')),
  tipo text not null default 'texto' check (tipo in ('texto', 'aviso_prazo', 'midia')),
  texto text not null default '',
  status text not null default 'pendente'
    check (status in ('pendente', 'enviando', 'enviada', 'entregue', 'lida', 'falhou', 'sem_telefone', 'recebida')),
  erro text,
  wa_id text unique,
  autor_id uuid references public.perfis,
  tentativas int not null default 0,
  created_at timestamptz not null default now(),
  enviada_em timestamptz
);
create index ix_whatsapp_mensagens_conversa on public.whatsapp_mensagens (conversa_id, created_at);
create index ix_whatsapp_mensagens_demanda on public.whatsapp_mensagens (demanda_id, created_at);
create index ix_whatsapp_mensagens_pendentes on public.whatsapp_mensagens (created_at) where status = 'pendente';

-- Uma linha só: o n8n grava se o número está conectado.
create table public.whatsapp_status (
  id smallint primary key default 1 check (id = 1),
  conectado boolean not null default false,
  numero text,
  atualizado_em timestamptz not null default now()
);
insert into public.whatsapp_status (id) values (1);

-- Conversa de um número (cria se não existir) ---------------------------
create or replace function public.whatsapp_conversa_do_numero(p_whatsapp text, p_nome text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.whatsapp_conversas (whatsapp, lojista_id, nome)
  values (
    p_whatsapp,
    (select l.id from public.lojistas l where l.whatsapp = p_whatsapp order by l.updated_at desc limit 1),
    nullif(btrim(p_nome), '')
  )
  on conflict (whatsapp) do update
    set lojista_id = coalesce(public.whatsapp_conversas.lojista_id, excluded.lojista_id),
        nome = coalesce(excluded.nome, public.whatsapp_conversas.nome)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.whatsapp_registrar_ultima()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.conversa_id is not null then
    update public.whatsapp_conversas
    set ultima_mensagem = left(new.texto, 200),
        ultima_mensagem_em = new.created_at,
        nao_lidas = nao_lidas + case when new.direcao = 'entrada' then 1 else 0 end
    where id = new.conversa_id;
  end if;
  return null;
end;
$$;

create trigger trg_whatsapp_mensagens_ultima
  after insert on public.whatsapp_mensagens
  for each row execute function public.whatsapp_registrar_ultima();

-- Aviso de prazo --------------------------------------------------------
create or replace function public.criar_aviso_prazo(p_demanda uuid, p_autor uuid)
returns public.whatsapp_mensagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.demandas;
  l public.lojistas;
  v_loja text;
  v_texto text;
  m public.whatsapp_mensagens;
begin
  select * into d from public.demandas where id = p_demanda;
  if d.data_liberacao is null then
    raise exception 'A demanda ainda não tem proposta emitida.' using errcode = 'P0001';
  end if;
  select * into l from public.lojistas where id = d.lojista_id;
  select nome into v_loja from public.lojas where id = d.loja_proposta_id;

  v_texto := format(
    E'Olá, %s!\n\nA proposta %s do veículo %s, placa %s, foi emitida.\n\nO veículo estará liberado a partir de *%s*.\n\n%s',
    coalesce(nullif(btrim(l.nome_fantasia), ''), l.razao_social),
    d.numero_proposta,
    btrim(concat_ws(' ', d.veiculo_snapshot ->> 'marca', d.veiculo_snapshot ->> 'modelo')),
    d.placa,
    to_char(d.data_liberacao, 'DD/MM/YYYY'),
    coalesce(v_loja, 'Repasse')
  );

  insert into public.whatsapp_mensagens (conversa_id, demanda_id, lojista_id, direcao, tipo, texto, status, autor_id)
  values (
    case when l.whatsapp is not null then public.whatsapp_conversa_do_numero(l.whatsapp) end,
    d.id,
    l.id,
    'saida',
    'aviso_prazo',
    v_texto,
    case when l.whatsapp is null then 'sem_telefone' else 'pendente' end,
    p_autor
  )
  returning * into m;
  return m;
end;
$$;

create or replace function public.demanda_eventos_aviso_prazo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.para_status = 'proposta_emitida' then
    perform public.criar_aviso_prazo(new.demanda_id, new.autor_id);
  end if;
  return null;
end;
$$;

create trigger trg_demanda_eventos_aviso_prazo
  after insert on public.demanda_eventos
  for each row execute function public.demanda_eventos_aviso_prazo();

-- Repasse reenvia (ex.: o lojista ganhou WhatsApp depois, ou o envio falhou).
create or replace function public.reenviar_aviso_prazo(p_demanda uuid)
returns public.whatsapp_mensagens
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse pode reenviar o aviso.' using errcode = '42501';
  end if;
  return public.criar_aviso_prazo(p_demanda, auth.uid());
end;
$$;

-- Conversa pela Esteira -------------------------------------------------
create or replace function public.enviar_whatsapp(p_conversa uuid, p_texto text)
returns public.whatsapp_mensagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.whatsapp_conversas;
  m public.whatsapp_mensagens;
begin
  if public.papel_atual() not in ('repasse', 'gestor') then
    raise exception 'Apenas repasse e gestor podem responder pelo WhatsApp.' using errcode = '42501';
  end if;
  if nullif(btrim(p_texto), '') is null then
    raise exception 'Escreva a mensagem.' using errcode = '23502';
  end if;
  if length(p_texto) > 4000 then
    raise exception 'Mensagem longa demais.' using errcode = '22001';
  end if;
  select * into c from public.whatsapp_conversas where id = p_conversa;
  if not found then
    raise exception 'Conversa não encontrada.' using errcode = 'P0002';
  end if;
  insert into public.whatsapp_mensagens (conversa_id, lojista_id, direcao, tipo, texto, autor_id)
  values (c.id, c.lojista_id, 'saida', 'texto', btrim(p_texto), auth.uid())
  returning * into m;
  return m;
end;
$$;

-- Abre (ou cria) a conversa com um lojista, para o atalho da demanda.
create or replace function public.conversa_do_lojista(p_lojista uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_numero text;
begin
  if public.papel_atual() not in ('repasse', 'gestor') then
    raise exception 'Apenas repasse e gestor acessam as conversas.' using errcode = '42501';
  end if;
  select whatsapp into v_numero from public.lojistas where id = p_lojista;
  if v_numero is null then
    raise exception 'Esse lojista não tem WhatsApp cadastrado.' using errcode = '23502';
  end if;
  return public.whatsapp_conversa_do_numero(v_numero);
end;
$$;

create or replace function public.marcar_conversa_lida(p_conversa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.papel_atual() not in ('repasse', 'gestor') then
    raise exception 'Apenas repasse e gestor acessam as conversas.' using errcode = '42501';
  end if;
  update public.whatsapp_conversas set nao_lidas = 0 where id = p_conversa and nao_lidas <> 0;
end;
$$;

-- Funções do n8n (service_role) -----------------------------------------
-- Pega as próximas pendentes e marca como 'enviando'. 'enviando' parado há
-- mais de 5 min (n8n caiu no meio) volta para a fila.
create or replace function public.whatsapp_pegar_pendentes(p_limite int default 20)
returns table (id uuid, whatsapp text, texto text)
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
    order by m.created_at
    limit greatest(1, least(p_limite, 50))
    for update skip locked
  )
  update public.whatsapp_mensagens m
  set status = 'enviando', enviada_em = now(), tentativas = m.tentativas + 1
  from prox, public.whatsapp_conversas c
  where m.id = prox.id and c.id = m.conversa_id
  returning m.id, c.whatsapp, m.texto;
end;
$$;

create or replace function public.whatsapp_resultado_envio(p_id uuid, p_ok boolean, p_wa_id text default null, p_erro text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.whatsapp_mensagens
  set status = case
        when p_ok then 'enviada'
        when tentativas < 3 then 'pendente'
        else 'falhou'
      end,
      wa_id = coalesce(nullif(p_wa_id, ''), wa_id),
      erro = case when p_ok then null else left(p_erro, 500) end,
      enviada_em = case when p_ok then now() else enviada_em end
  where id = p_id;
end;
$$;

-- Mensagem do webhook messages.upsert do Evolution. Idempotente pelo wa_id.
-- p_saida: mensagem digitada direto no celular do chip (aparece na conversa
-- como enviada). As enviadas pela Esteira já têm wa_id e são ignoradas.
create or replace function public.whatsapp_receber(
  p_whatsapp text,
  p_texto text,
  p_wa_id text,
  p_nome text default null,
  p_tipo text default 'texto',
  p_quando timestamptz default null,
  p_saida boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_numero text := public.normalizar_whatsapp(p_whatsapp);
  v_conversa uuid;
  v_id uuid;
begin
  if v_numero is null then
    return null;   -- grupo, número estrangeiro ou inválido: ignora
  end if;
  if exists (select 1 from public.whatsapp_mensagens where wa_id = p_wa_id) then
    return null;
  end if;
  v_conversa := public.whatsapp_conversa_do_numero(v_numero, case when p_saida then null else p_nome end);
  insert into public.whatsapp_mensagens (conversa_id, lojista_id, direcao, tipo, texto, status, wa_id, created_at)
  values (
    v_conversa,
    (select lojista_id from public.whatsapp_conversas where id = v_conversa),
    case when p_saida then 'saida' else 'entrada' end,
    case when p_tipo in ('texto', 'midia') then p_tipo else 'texto' end,
    coalesce(p_texto, ''),
    case when p_saida then 'enviada' else 'recebida' end,
    p_wa_id,
    coalesce(p_quando, now())
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Status vindo do WhatsApp (messages.update). Nunca volta de 'lida' para 'entregue'.
create or replace function public.whatsapp_atualizar_status(p_wa_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('enviada', 'entregue', 'lida') then
    return;
  end if;
  update public.whatsapp_mensagens
  set status = p_status
  where wa_id = p_wa_id
    and direcao = 'saida'
    and array_position(array['enviando', 'enviada', 'entregue', 'lida'], status)
        < array_position(array['enviando', 'enviada', 'entregue', 'lida'], p_status);
end;
$$;

create or replace function public.whatsapp_conexao(p_conectado boolean, p_numero text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.whatsapp_status
  set conectado = p_conectado, numero = coalesce(p_numero, numero), atualizado_em = now()
  where id = 1;
$$;

-- registrar_venda: lojista precisa ter WhatsApp ------------------------
do $$
declare
  v_def text := pg_get_functiondef('public.registrar_venda(text, smallint, numeric, text, jsonb, uuid, jsonb, jsonb)'::regprocedure);
  v_novo text;
begin
  v_novo := replace(
    v_def,
    $old$  insert into public.demandas (veiculo_id, lojista_id, loja_proposta_id, valor_venda, observacao)$old$,
    $new$  if not exists (select 1 from public.lojistas l where l.id = v_lojista and l.whatsapp is not null) then
    raise exception 'Informe o WhatsApp do lojista: o aviso de prazo vai para ele.' using errcode = '23502';
  end if;

  insert into public.demandas (veiculo_id, lojista_id, loja_proposta_id, valor_venda, observacao)$new$
  );
  if v_novo = v_def then
    raise exception 'Não foi possível atualizar registrar_venda';
  end if;
  execute v_novo;
end;
$$;

-- Permissões ------------------------------------------------------------
alter table public.whatsapp_conversas enable row level security;
alter table public.whatsapp_mensagens enable row level security;
alter table public.whatsapp_status enable row level security;
revoke all on public.whatsapp_conversas, public.whatsapp_mensagens, public.whatsapp_status from anon, authenticated;

grant select on public.whatsapp_conversas, public.whatsapp_mensagens, public.whatsapp_status to authenticated;

create policy whatsapp_conversas_select on public.whatsapp_conversas
  for select to authenticated
  using (public.papel_atual() in ('repasse', 'gestor'));

-- Vendedor vê os avisos das próprias demandas.
create policy whatsapp_mensagens_select on public.whatsapp_mensagens
  for select to authenticated
  using (
    public.papel_atual() in ('repasse', 'gestor')
    or (demanda_id is not null and exists (select 1 from public.demandas d where d.id = demanda_id))
  );

create policy whatsapp_status_select on public.whatsapp_status
  for select to authenticated
  using (public.papel_atual() is not null);

revoke execute on function
  public.normalizar_whatsapp(text),
  public.definir_telefone_lojista(uuid, text),
  public.whatsapp_conversa_do_numero(text, text),
  public.whatsapp_registrar_ultima(),
  public.criar_aviso_prazo(uuid, uuid),
  public.demanda_eventos_aviso_prazo(),
  public.reenviar_aviso_prazo(uuid),
  public.enviar_whatsapp(uuid, text),
  public.conversa_do_lojista(uuid),
  public.marcar_conversa_lida(uuid),
  public.whatsapp_pegar_pendentes(int),
  public.whatsapp_resultado_envio(uuid, boolean, text, text),
  public.whatsapp_receber(text, text, text, text, text, timestamptz, boolean),
  public.whatsapp_atualizar_status(text, text),
  public.whatsapp_conexao(boolean, text)
from public, anon, authenticated;

grant execute on function
  public.normalizar_whatsapp(text),
  public.definir_telefone_lojista(uuid, text),
  public.reenviar_aviso_prazo(uuid),
  public.enviar_whatsapp(uuid, text),
  public.conversa_do_lojista(uuid),
  public.marcar_conversa_lida(uuid)
to authenticated;

grant execute on function
  public.whatsapp_pegar_pendentes(int),
  public.whatsapp_resultado_envio(uuid, boolean, text, text),
  public.whatsapp_receber(text, text, text, text, text, timestamptz, boolean),
  public.whatsapp_atualizar_status(text, text),
  public.whatsapp_conexao(boolean, text)
to service_role;

alter publication supabase_realtime add table public.whatsapp_conversas, public.whatsapp_mensagens, public.whatsapp_status;
