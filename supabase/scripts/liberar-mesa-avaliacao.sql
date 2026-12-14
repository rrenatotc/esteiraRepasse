-- Libera uma pessoa como "mesa de avaliação" da Linkagem (ex.: o John).
-- Rode DEPOIS que ela criar a conta no app (Entrar → Criar conta).
-- Supabase → SQL Editor → cole e rode. Troque o e-mail se for outra pessoa.
--
-- O que faz: ativa a conta com papel repasse e põe na lista de aprovadores.
-- Para os vendedores aparece só "mesa de avaliação", nunca o nome.
-- usuario_bravos (código dele em GER_USUARIO) fica nulo até a TI informar.

do $$
declare
  v_email text := 'john.repasse@carburgo.com.br';
  v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(v_email);
  if v_id is null then
    raise exception 'Ainda não existe conta com o e-mail %. Peça para criar a conta no app primeiro.', v_email;
  end if;

  update public.perfis set ativo = true, papel = 'repasse' where id = v_id;

  insert into public.linkagem_aprovadores (user_id)
  values (v_id)
  on conflict (user_id) do nothing;

  raise notice 'Pronto: % liberado como mesa de avaliação.', v_email;
end;
$$;
