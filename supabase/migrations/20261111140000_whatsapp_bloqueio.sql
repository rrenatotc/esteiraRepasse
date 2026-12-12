-- 1.5.1: apagar e bloquear conversas do WhatsApp na Esteira.
-- Número bloqueado não aparece mais: as mensagens dele são ignoradas ao chegar.
-- (No celular do chip nada muda.)

create table public.whatsapp_bloqueados (
  whatsapp text primary key check (whatsapp ~ '^55\d{10,11}$'),
  nome text,
  autor_id uuid references public.perfis,
  created_at timestamptz not null default now()
);
alter table public.whatsapp_bloqueados enable row level security;
revoke all on public.whatsapp_bloqueados from anon, authenticated;
grant select on public.whatsapp_bloqueados to authenticated;
create policy whatsapp_bloqueados_select on public.whatsapp_bloqueados
  for select to authenticated using (public.papel_atual() = 'repasse');

-- Pedido do repasse em 11/11/2026: conversa já apagada, número bloqueado.
insert into public.whatsapp_bloqueados (whatsapp, nome) values ('5551996354616', 'Katiele Brizolla');

-- Apaga a conversa e as mensagens dela na Esteira e bloqueia o número.
create or replace function public.apagar_conversa(p_conversa uuid, p_bloquear boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.whatsapp_conversas;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse apaga conversas.' using errcode = '42501';
  end if;
  select * into c from public.whatsapp_conversas where id = p_conversa;
  if not found then
    return;
  end if;
  if c.grupo then
    raise exception 'O grupo não pode ser apagado por aqui.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.whatsapp_mensagens where conversa_id = c.id and demanda_id is not null) then
    raise exception 'Esta conversa tem avisos de vendas da Esteira e não pode ser apagada.' using errcode = 'P0001';
  end if;
  delete from public.whatsapp_mensagens where conversa_id = c.id;
  delete from public.whatsapp_conversas where id = c.id;
  if p_bloquear then
    insert into public.whatsapp_bloqueados (whatsapp, nome, autor_id)
    values (c.whatsapp, c.nome, auth.uid())
    on conflict (whatsapp) do nothing;
  end if;
end;
$$;

-- Mensagem que chega de número bloqueado: ignorada.
do $$
declare
  v_def text := pg_get_functiondef('public.whatsapp_receber(text, text, text, text, text, timestamptz, boolean)'::regprocedure);
  v_novo text;
begin
  v_novo := replace(
    v_def,
    $old$  if exists (select 1 from public.whatsapp_mensagens where wa_id = p_wa_id) then$old$,
    $new$  if exists (select 1 from public.whatsapp_bloqueados where whatsapp = v_numero) then
    return null;
  end if;
  if exists (select 1 from public.whatsapp_mensagens where wa_id = p_wa_id) then$new$
  );
  if v_novo = v_def then
    raise exception 'Não foi possível atualizar whatsapp_receber';
  end if;
  execute v_novo;
end;
$$;

revoke execute on function public.apagar_conversa(uuid, boolean) from public, anon, authenticated;
grant execute on function public.apagar_conversa(uuid, boolean) to authenticated;
