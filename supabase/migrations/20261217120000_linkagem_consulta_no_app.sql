-- Linkagem: o próprio app consulta a placa no Bravos (Oracle, só leitura) e
-- devolve o resultado por aqui. Antes só a ponte (service_role) fazia isso.
-- A gravação no Bravos continua só na ponte.
--
-- Quem pode registrar: o vendedor que pediu, a mesa de avaliação, repasse ou
-- gestor. Só vale para pedidos ainda em 'consultando' (a função da ponte
-- ignora os demais). O valor que chega aqui é só o sugerido: quem decide o
-- valor gravado é o aprovador.

create or replace function public.registrar_consulta_linkagem(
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
  if public.papel_atual() is null then
    raise exception 'Seu usuário não está ativo.' using errcode = '42501';
  end if;
  select * into v from public.linkagens where id = p_id;
  if not found or not (
    v.solicitante = auth.uid()
    or public.eh_aprovador_linkagem()
    or public.papel_atual() in ('repasse', 'gestor')
  ) then
    raise exception 'Linkagem não encontrada.' using errcode = 'P0002';
  end if;
  if p_valor is not null and (p_valor < 0 or p_valor > 5000000) then
    raise exception 'Valor inválido.' using errcode = '22023';
  end if;

  return public.ponte_resultado_consulta(
    p_id, p_ok, p_origem, p_origem_empresa, p_origem_avaliacao, p_valor, p_validade,
    coalesce(p_avisos, '{}'), p_motivo, p_ja_linkada
  );
end;
$$;

revoke execute on function public.registrar_consulta_linkagem(
  bigint, boolean, jsonb, smallint, bigint, numeric, date, text[], text, bigint
) from public, anon;

grant execute on function public.registrar_consulta_linkagem(
  bigint, boolean, jsonb, smallint, bigint, numeric, date, text[], text, bigint
) to authenticated;
