-- Cadastro próprio: o vendedor cria a conta (e-mail + senha dele) no app.
-- A conta nasce INATIVA (regra que já existia) e o repasse libera com um
-- clique em Usuários. Sem envio de e-mail por enquanto, é o que impede alguém
-- de criar conta e ver dados só por ter o app.

-- Lojas para a tela de cadastro (antes do login). Só código e nome.
create or replace function public.lojas_para_cadastro()
returns table (codigo text, nome text)
language sql
stable
security definer
set search_path = ''
as $$
  select l.codigo, l.nome from public.lojas l where l.ativa order by l.codigo
$$;

revoke execute on function public.lojas_para_cadastro() from public;
grant execute on function public.lojas_para_cadastro() to anon, authenticated;

-- O cadastro manda nome e loja em raw_user_meta_data.
create or replace function public.criar_perfil_novo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (id, nome, email, papel, loja_id, ativo)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1), 'Usuário'),
    new.email,
    'vendedor',
    (select l.id from public.lojas l where l.codigo = btrim(new.raw_user_meta_data ->> 'loja') and l.ativa),
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
