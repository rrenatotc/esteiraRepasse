-- 1.5.1: novo texto do aviso de prazo e modo de teste.
-- O aviso agora fala do início do prazo de 6 dias, do valor negociado e pede
-- os documentos certos para o lojista: CPF → CNH e comprovante de residência;
-- CNPJ → contrato social e CNH. Com um número em contatos_processo 'teste',
-- todo aviso vai para esse número em vez do lojista.

alter table public.contatos_processo drop constraint contatos_processo_chave_check;
alter table public.contatos_processo
  add constraint contatos_processo_chave_check check (chave in ('despachante', 'diretoria', 'teste'));
insert into public.contatos_processo (chave) values ('teste') on conflict (chave) do nothing;

create or replace function public.formatar_reais(p numeric)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'R$ ' || replace(replace(replace(to_char(p, 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.')
$$;

create or replace function public.texto_aviso_prazo(p_demanda uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d public.demandas;
  l public.lojistas;
  v_loja text;
  v_documentos text;
begin
  select * into d from public.demandas where id = p_demanda;
  select * into l from public.lojistas where id = d.lojista_id;
  select nome into v_loja from public.lojas where id = d.loja_proposta_id;
  v_documentos := case l.tipo
    when 'cpf' then '*CNH* e *comprovante de residência*'
    else '*Contrato social* e *CNH*'
  end;
  return format(
    E'Olá, *%s*!\n\n'
    || E'A proposta do veículo *%s*, placa *%s*, foi emitida. A partir de hoje começa a contar o prazo de *6 dias* para a liberação do veículo, previsto para *%s*.\n\n'
    || E'Para darmos andamento, envie por gentileza:\n'
    || E'• Comprovante de pagamento no valor de *%s*\n'
    || E'• %s\n\n'
    || E'Qualquer dúvida, é só responder esta mensagem.\n%s',
    coalesce(nullif(btrim(l.nome_fantasia), ''), l.razao_social),
    btrim(concat_ws(' ', d.veiculo_snapshot ->> 'marca', d.veiculo_snapshot ->> 'modelo')),
    d.placa,
    to_char(d.data_liberacao, 'DD/MM/YYYY'),
    public.formatar_reais(d.valor_venda),
    v_documentos,
    coalesce(v_loja, 'Repasse')
  );
end;
$$;

create or replace function public.criar_aviso_prazo(p_demanda uuid, p_autor uuid)
returns public.whatsapp_mensagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.demandas;
  l public.lojistas;
  v_teste text;
  v_destino text;
  m public.whatsapp_mensagens;
begin
  select * into d from public.demandas where id = p_demanda;
  if d.data_liberacao is null then
    raise exception 'A demanda ainda não tem proposta emitida.' using errcode = 'P0001';
  end if;
  select * into l from public.lojistas where id = d.lojista_id;
  -- Modo de teste: tudo vai para o número de teste.
  select whatsapp into v_teste from public.contatos_processo where chave = 'teste';
  v_destino := coalesce(v_teste, l.whatsapp);

  insert into public.whatsapp_mensagens (conversa_id, demanda_id, lojista_id, direcao, tipo, texto, status, autor_id)
  values (
    case when v_destino is not null then public.whatsapp_conversa_do_numero(v_destino) end,
    d.id,
    l.id,
    'saida',
    'aviso_prazo',
    public.texto_aviso_prazo(d.id),
    case when v_destino is null then 'sem_telefone' else 'pendente' end,
    p_autor
  )
  returning * into m;
  return m;
end;
$$;

revoke execute on function public.formatar_reais(numeric), public.texto_aviso_prazo(uuid) from public, anon, authenticated;
grant execute on function public.formatar_reais(numeric) to authenticated;
