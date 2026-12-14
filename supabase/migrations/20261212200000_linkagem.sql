-- Linkagem de veículo no Bravos.
--
-- Fluxo (máquina de estados em status_linkagem):
--   vendedor  solicitar_linkagem      → consultando
--   ponte     ponte_resultado_consulta → aguardando_aprovacao | linkada (já existia) | erro
--   aprovador aprovar_linkagem        → aprovada        (valor final; o Bravos só aceita INSERT)
--   ponte     ponte_pegar('aprovada') → gravando
--   ponte     ponte_resultado_gravacao → linkada | aprovada (nova tentativa) | erro
--   aprovador recusar_linkagem / reenviar_linkagem; vendedor cancelar_linkagem
--
-- A "ponte" é o serviço linkagem/ponte que roda num PC da rede com acesso ao
-- Oracle (CNP.VEI_AVALIACAO). Só ela tem a service_role; os apps nunca falam
-- com o Oracle.

insert into public.lojas (codigo, nome) values ('7.1', 'HUWU')
on conflict (codigo) do nothing;

create type public.status_linkagem as enum (
  'consultando', 'aguardando_aprovacao', 'aprovada', 'gravando', 'linkada', 'recusada', 'erro'
);

-- Quem aprova (o John). usuario_bravos = código em GER_USUARIO, gravado em
-- VEI_AVALIACAO.USUARIO_APROVADOR.
create table public.linkagem_aprovadores (
  user_id uuid primary key references public.perfis on delete cascade,
  usuario_bravos integer check (usuario_bravos > 0),
  created_at timestamptz not null default now()
);

create table public.linkagens (
  id bigint generated always as identity primary key,
  solicitante uuid not null references public.perfis,
  solicitante_nome text, -- cópia do nome: o aprovador não lê perfis de outros (RLS)
  cliente bigint not null check (cliente between 1 and 9999999999),
  placa text not null check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  loja_id smallint not null references public.lojas,
  empresa smallint not null check (empresa > 0),
  revenda smallint not null check (revenda > 0),
  status public.status_linkagem not null default 'consultando',
  -- Resultado da consulta no Oracle (avaliação de origem).
  origem_empresa smallint,
  origem_avaliacao bigint,
  origem jsonb,
  valor_avaliado numeric(12, 2),
  validade_origem date,
  avisos text[] not null default '{}',
  -- Aprovação.
  valor_aprovado numeric(12, 2) check (valor_aprovado > 0 and valor_aprovado <= 5000000),
  aprovado_por uuid references public.perfis,
  aprovado_em timestamptz,
  decidido_por uuid references public.perfis,
  motivo text,
  -- Gravação no Bravos.
  avaliacao_bravos bigint,
  tentativas smallint not null default 0,
  gravado_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint linkagem_aprovada_tem_valor check (
    status not in ('aprovada', 'gravando') or (valor_aprovado is not null and aprovado_por is not null)
  ),
  constraint linkagem_linkada_tem_numero check (status <> 'linkada' or avaliacao_bravos is not null)
);

comment on table public.linkagens is 'Pedidos de linkagem (cliente + placa + loja) gravados no Bravos como nova avaliação.';

-- Um pedido aberto por cliente + placa + loja. Recusado libera para pedir de novo.
create unique index ux_linkagens_aberta on public.linkagens (cliente, placa, loja_id)
  where status <> 'recusada';
create index ix_linkagens_status on public.linkagens (status, created_at);
create index ix_linkagens_solicitante on public.linkagens (solicitante, created_at desc);

create trigger trg_linkagens_updated_at
  before update on public.linkagens
  for each row execute function public.set_updated_at();

-- Auditoria: quem fez o quê, com valor antes/depois.
create table public.linkagem_eventos (
  id bigint generated always as identity primary key,
  linkagem_id bigint not null references public.linkagens on delete cascade,
  quem uuid references public.perfis,
  tipo text not null,
  detalhe jsonb not null default '{}'::jsonb,
  em timestamptz not null default now()
);
create index ix_linkagem_eventos on public.linkagem_eventos (linkagem_id, em);

-- Batimento da ponte: os apps mostram "ponte desligada" se ficar velho.
create table public.linkagem_ponte (
  id smallint primary key default 1 check (id = 1),
  visto_em timestamptz,
  versao text,
  oracle_ok boolean,
  mensagem text
);
insert into public.linkagem_ponte (id) values (1);

-- Helpers ----------------------------------------------------------------

create or replace function public.eh_aprovador_linkagem()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.linkagem_aprovadores a
    join public.perfis p on p.id = a.user_id
    where a.user_id = auth.uid() and p.ativo
  )
$$;

create or replace function public.registrar_evento_linkagem(p_id bigint, p_tipo text, p_detalhe jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.linkagem_eventos (linkagem_id, quem, tipo, detalhe)
  values (p_id, auth.uid(), p_tipo, coalesce(p_detalhe, '{}'::jsonb))
$$;

-- Vendedor ---------------------------------------------------------------

create or replace function public.solicitar_linkagem(p_cliente bigint, p_placa text, p_loja text)
returns public.linkagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_placa text := public.normalizar_placa(p_placa);
  v_loja public.lojas;
  v_existente bigint;
  v_linha public.linkagens;
begin
  if public.papel_atual() is null then
    raise exception 'Seu usuário não está ativo.' using errcode = '42501';
  end if;
  if p_cliente is null or p_cliente < 1 or p_cliente > 9999999999 then
    raise exception 'Código do cliente inválido.' using errcode = '22023';
  end if;
  if v_placa !~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$' then
    raise exception 'Placa inválida.' using errcode = '22023';
  end if;

  select * into v_loja from public.lojas where codigo = btrim(p_loja) and ativa;
  if not found or v_loja.codigo !~ '^[0-9]+\.[0-9]+$' then
    raise exception 'Loja inválida ou inativa.' using errcode = '22023';
  end if;

  select id into v_existente
  from public.linkagens
  where cliente = p_cliente and placa = v_placa and loja_id = v_loja.id and status <> 'recusada';
  if found then
    raise exception 'Já existe a linkagem #% desta placa para este cliente nesta loja.', v_existente
      using errcode = '23505';
  end if;

  insert into public.linkagens (solicitante, solicitante_nome, cliente, placa, loja_id, empresa, revenda)
  values (
    auth.uid(), (select nome from public.perfis where id = auth.uid()), p_cliente, v_placa, v_loja.id,
    split_part(v_loja.codigo, '.', 1)::smallint,
    split_part(v_loja.codigo, '.', 2)::smallint
  )
  returning * into v_linha;

  perform public.registrar_evento_linkagem(v_linha.id, 'solicitada',
    jsonb_build_object('cliente', p_cliente, 'placa', v_placa, 'loja', v_loja.codigo));
  return v_linha;
end;
$$;

create or replace function public.cancelar_linkagem(p_id bigint)
returns public.linkagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.linkagens;
begin
  select * into v from public.linkagens where id = p_id for update;
  if not found or v.solicitante <> auth.uid() then
    raise exception 'Linkagem não encontrada.' using errcode = 'P0002';
  end if;
  if v.status not in ('consultando', 'aguardando_aprovacao', 'erro') then
    raise exception 'Esta linkagem não pode mais ser cancelada.' using errcode = '55000';
  end if;
  update public.linkagens
     set status = 'recusada', decidido_por = auth.uid(), motivo = 'Cancelada pelo vendedor'
   where id = p_id
  returning * into v;
  perform public.registrar_evento_linkagem(p_id, 'cancelada');
  return v;
end;
$$;

-- Aprovador --------------------------------------------------------------

create or replace function public.aprovar_linkagem(p_id bigint, p_valor numeric, p_confirmar_vencida boolean default false)
returns public.linkagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.linkagens;
begin
  if not public.eh_aprovador_linkagem() then
    raise exception 'Só o aprovador pode aprovar linkagens.' using errcode = '42501';
  end if;
  if p_valor is null or p_valor <= 0 or p_valor > 5000000 then
    raise exception 'Valor inválido.' using errcode = '22023';
  end if;

  select * into v from public.linkagens where id = p_id for update;
  if not found then
    raise exception 'Linkagem não encontrada.' using errcode = 'P0002';
  end if;
  if v.status <> 'aguardando_aprovacao' then
    -- Duplo clique ou outra janela: não aprova duas vezes.
    raise exception 'Esta linkagem já foi decidida (%).', v.status using errcode = '55000';
  end if;
  if v.validade_origem < current_date and not coalesce(p_confirmar_vencida, false) then
    raise exception 'AVALIACAO_VENCIDA' using errcode = '55000',
      hint = 'A avaliação de origem venceu. Confirme o valor para gravar com nova validade.';
  end if;

  update public.linkagens
     set status = 'aprovada', valor_aprovado = round(p_valor, 2),
         aprovado_por = auth.uid(), aprovado_em = now(), decidido_por = auth.uid(), motivo = null
   where id = p_id
  returning * into v;

  perform public.registrar_evento_linkagem(p_id, 'aprovada',
    jsonb_build_object('valor_avaliado', v.valor_avaliado, 'valor_aprovado', v.valor_aprovado,
                       'vencida_confirmada', v.validade_origem < current_date));
  return v;
end;
$$;

create or replace function public.recusar_linkagem(p_id bigint, p_motivo text)
returns public.linkagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.linkagens;
begin
  if not public.eh_aprovador_linkagem() then
    raise exception 'Só o aprovador pode recusar linkagens.' using errcode = '42501';
  end if;
  if nullif(btrim(p_motivo), '') is null then
    raise exception 'Informe o motivo da recusa.' using errcode = '22023';
  end if;
  select * into v from public.linkagens where id = p_id for update;
  if not found then
    raise exception 'Linkagem não encontrada.' using errcode = 'P0002';
  end if;
  if v.status not in ('aguardando_aprovacao', 'erro') then
    raise exception 'Esta linkagem não pode ser recusada (%).', v.status using errcode = '55000';
  end if;
  update public.linkagens
     set status = 'recusada', decidido_por = auth.uid(), motivo = left(btrim(p_motivo), 500)
   where id = p_id
  returning * into v;
  perform public.registrar_evento_linkagem(p_id, 'recusada', jsonb_build_object('motivo', v.motivo));
  return v;
end;
$$;

-- Erro → tenta de novo. Com valor aprovado volta para a gravação; sem, refaz a consulta.
create or replace function public.reenviar_linkagem(p_id bigint)
returns public.linkagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.linkagens;
begin
  if not public.eh_aprovador_linkagem() then
    raise exception 'Só o aprovador pode reenviar linkagens.' using errcode = '42501';
  end if;
  select * into v from public.linkagens where id = p_id for update;
  if not found or v.status <> 'erro' then
    raise exception 'Só linkagens com erro podem ser reenviadas.' using errcode = '55000';
  end if;
  update public.linkagens
     set status = case when valor_aprovado is null then 'consultando' else 'aprovada' end::public.status_linkagem,
         tentativas = 0, motivo = null
   where id = p_id
  returning * into v;
  perform public.registrar_evento_linkagem(p_id, 'reenviada');
  return v;
end;
$$;

-- Ponte (service_role) ---------------------------------------------------

create or replace function public.ponte_batimento(p_versao text, p_oracle_ok boolean, p_mensagem text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.linkagem_ponte
     set visto_em = now(), versao = p_versao, oracle_ok = p_oracle_ok, mensagem = left(p_mensagem, 300)
   where id = 1
$$;

-- Pega trabalho. 'aprovada' vira 'gravando' na mesma transação (dois
-- processos da ponte nunca pegam o mesmo pedido). 'gravando' parado há mais de
-- 2 min também volta: a ponte confere no Oracle se já gravou antes de gravar.
create or replace function public.ponte_pegar(p_status public.status_linkagem, p_limite int default 10)
returns setof public.linkagens
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status = 'consultando' then
    return query
      select * from public.linkagens
      where status = 'consultando'
      order by created_at
      limit greatest(1, least(p_limite, 50));
  elsif p_status = 'aprovada' then
    return query
      update public.linkagens l
         set status = 'gravando', tentativas = l.tentativas + 1
       where l.id in (
         select id from public.linkagens
         where status = 'aprovada'
            or (status = 'gravando' and updated_at < now() - interval '2 minutes')
         order by aprovado_em
         limit greatest(1, least(p_limite, 50))
         for update skip locked
       )
      returning l.*;
  else
    raise exception 'Status não suportado: %', p_status;
  end if;
end;
$$;

create or replace function public.ponte_resultado_consulta(
  p_id bigint,
  p_ok boolean,
  p_origem jsonb default null,
  p_origem_empresa smallint default null,
  p_origem_avaliacao bigint default null,
  p_valor numeric default null,
  p_validade date default null,
  p_avisos text[] default '{}',
  p_motivo text default null,
  p_ja_linkada bigint default null
)
returns public.linkagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.linkagens;
begin
  select * into v from public.linkagens where id = p_id for update;
  -- Cancelado ou já processado enquanto consultava: ignora.
  if not found or v.status <> 'consultando' then
    return v;
  end if;

  update public.linkagens
     set origem = p_origem,
         origem_empresa = p_origem_empresa,
         origem_avaliacao = p_origem_avaliacao,
         valor_avaliado = p_valor,
         validade_origem = p_validade,
         avisos = coalesce(p_avisos, '{}'),
         motivo = case when p_ok then null else left(p_motivo, 500) end,
         avaliacao_bravos = p_ja_linkada,
         gravado_em = case when p_ja_linkada is not null then now() end,
         status = case
           when p_ja_linkada is not null then 'linkada'
           when p_ok then 'aguardando_aprovacao'
           else 'erro'
         end::public.status_linkagem
   where id = p_id
  returning * into v;

  perform public.registrar_evento_linkagem(p_id,
    case when p_ja_linkada is not null then 'ja_existia' when p_ok then 'consultada' else 'erro_consulta' end,
    jsonb_build_object('origem_empresa', p_origem_empresa, 'origem_avaliacao', p_origem_avaliacao,
                       'valor', p_valor, 'motivo', p_motivo, 'avaliacao_bravos', p_ja_linkada));
  return v;
end;
$$;

create or replace function public.ponte_resultado_gravacao(
  p_id bigint,
  p_ok boolean,
  p_avaliacao bigint default null,
  p_motivo text default null,
  p_definitivo boolean default false
)
returns public.linkagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.linkagens;
begin
  select * into v from public.linkagens where id = p_id for update;
  if not found or v.status <> 'gravando' then
    return v;
  end if;

  if p_ok then
    update public.linkagens
       set status = 'linkada', avaliacao_bravos = p_avaliacao, gravado_em = now(), motivo = null
     where id = p_id
    returning * into v;
    perform public.registrar_evento_linkagem(p_id, 'linkada',
      jsonb_build_object('empresa', v.empresa, 'avaliacao', p_avaliacao, 'valor', v.valor_aprovado));
  else
    -- Falha passageira (rede, Oracle fora): volta para a fila até 5 tentativas.
    update public.linkagens
       set status = case when p_definitivo or tentativas >= 5 then 'erro' else 'aprovada' end::public.status_linkagem,
           motivo = left(p_motivo, 500)
     where id = p_id
    returning * into v;
    perform public.registrar_evento_linkagem(p_id, 'erro_gravacao',
      jsonb_build_object('motivo', p_motivo, 'definitivo', p_definitivo, 'tentativas', v.tentativas));
  end if;
  return v;
end;
$$;

-- RLS e grants -----------------------------------------------------------

alter table public.linkagens enable row level security;
alter table public.linkagem_eventos enable row level security;
alter table public.linkagem_aprovadores enable row level security;
alter table public.linkagem_ponte enable row level security;

revoke all on public.linkagens, public.linkagem_eventos, public.linkagem_aprovadores, public.linkagem_ponte
  from anon, authenticated;

grant select on public.linkagens, public.linkagem_eventos, public.linkagem_ponte to authenticated;
grant select on public.linkagem_aprovadores to authenticated;

create policy linkagens_select on public.linkagens
  for select to authenticated
  using (
    solicitante = auth.uid()
    or public.eh_aprovador_linkagem()
    or public.papel_atual() in ('repasse', 'gestor')
  );

create policy linkagem_eventos_select on public.linkagem_eventos
  for select to authenticated
  using (exists (select 1 from public.linkagens l where l.id = linkagem_id));

create policy linkagem_aprovadores_select on public.linkagem_aprovadores
  for select to authenticated
  using (user_id = auth.uid() or public.papel_atual() in ('repasse', 'gestor'));

create policy linkagem_ponte_select on public.linkagem_ponte
  for select to authenticated
  using (public.papel_atual() is not null);

revoke execute on function
  public.eh_aprovador_linkagem(),
  public.registrar_evento_linkagem(bigint, text, jsonb),
  public.solicitar_linkagem(bigint, text, text),
  public.cancelar_linkagem(bigint),
  public.aprovar_linkagem(bigint, numeric, boolean),
  public.recusar_linkagem(bigint, text),
  public.reenviar_linkagem(bigint),
  public.ponte_batimento(text, boolean, text),
  public.ponte_pegar(public.status_linkagem, int),
  public.ponte_resultado_consulta(bigint, boolean, jsonb, smallint, bigint, numeric, date, text[], text, bigint),
  public.ponte_resultado_gravacao(bigint, boolean, bigint, text, boolean)
from public, anon, authenticated;

grant execute on function
  public.eh_aprovador_linkagem(),
  public.solicitar_linkagem(bigint, text, text),
  public.cancelar_linkagem(bigint),
  public.aprovar_linkagem(bigint, numeric, boolean),
  public.recusar_linkagem(bigint, text),
  public.reenviar_linkagem(bigint)
to authenticated;

grant execute on function
  public.ponte_batimento(text, boolean, text),
  public.ponte_pegar(public.status_linkagem, int),
  public.ponte_resultado_consulta(bigint, boolean, jsonb, smallint, bigint, numeric, date, text[], text, bigint),
  public.ponte_resultado_gravacao(bigint, boolean, bigint, text, boolean)
to service_role;

alter publication supabase_realtime add table public.linkagens, public.linkagem_ponte;
