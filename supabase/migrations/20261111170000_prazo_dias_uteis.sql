-- 1.5.3: o prazo de liberação é de 6 dias ÚTEIS (sábado e domingo não contam).
create or replace function public.somar_dias_uteis(p_data date, p_dias int)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v date := p_data;
  n int := 0;
begin
  if p_data is null then
    return null;
  end if;
  while n < p_dias loop
    v := v + 1;
    if extract(isodow from v) < 6 then
      n := n + 1;
    end if;
  end loop;
  return v;
end;
$$;

alter table public.demandas drop column data_liberacao;
alter table public.demandas
  add column data_liberacao date
  generated always as (public.somar_dias_uteis(data_emissao_proposta, 6)) stored;

-- Texto do aviso: deixa claro que são dias úteis.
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
  v_documentos text;
begin
  select * into d from public.demandas where id = p_demanda;
  select * into l from public.lojistas where id = d.lojista_id;
  v_documentos := case l.tipo
    when 'cpf' then '*CNH* e *comprovante de residência*'
    else '*Contrato social* e *CNH*'
  end;
  return format(
    E'Olá, *%s*!\n\n'
    || E'A proposta do veículo *%s*, placa *%s*, foi emitida. A partir de hoje começa a contar o prazo de *até 6 dias úteis* para a liberação do veículo, previsto para *%s*.\n\n'
    || E'Para darmos andamento, envie por gentileza:\n'
    || E'• Comprovante de pagamento no valor de *%s*\n'
    || E'• %s\n\n'
    || E'Ficamos no aguardo.',
    coalesce(nullif(btrim(l.nome_fantasia), ''), l.razao_social),
    btrim(concat_ws(' ', d.veiculo_snapshot ->> 'marca', d.veiculo_snapshot ->> 'modelo')),
    d.placa,
    to_char(d.data_liberacao, 'DD/MM/YYYY'),
    public.formatar_reais(d.valor_venda),
    v_documentos
  );
end;
$$;

revoke execute on function public.texto_aviso_prazo(uuid) from public, anon, authenticated;
