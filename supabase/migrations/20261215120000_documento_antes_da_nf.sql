-- 2.0.4: documentação adiantada. Com a proposta emitida (ainda sem NF), a
-- documentação já pode fazer o acordo (DUT físico) ou o requerimento (digital)
-- e deixar registrado. Quando a venda faturar, o processo já começa em
-- "Aguardando" em vez de "A preparar".

alter table public.demandas
  add column pre_documento public.documento_veiculo,
  add column pre_documento_em timestamptz,
  add column pre_documento_por uuid references public.perfis;

comment on column public.demandas.pre_documento is
  'Acordo (dut_verde) ou requerimento (digital) feito antes da NF.';

-- Marca (ou desmarca, com p_tipo nulo) o documento feito antes da NF.
create or replace function public.registrar_pre_documento(p_demanda uuid, p_tipo public.documento_veiculo)
returns public.demandas
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.demandas;
begin
  -- papel_atual() devolve 'repasse' também para quem é 'documentos'.
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse e a documentação registram documentos.' using errcode = '42501';
  end if;
  select * into d from public.demandas where id = p_demanda for update;
  if not found then
    raise exception 'Demanda não encontrada.' using errcode = 'P0002';
  end if;
  if d.etapa_documento is not null then
    raise exception 'Esta venda já foi faturada: use as etapas normais de Documentos.' using errcode = 'P0001';
  end if;
  if d.status not in ('em_proposta', 'proposta_emitida') then
    raise exception 'Só dá para adiantar o documento de vendas com proposta.' using errcode = 'P0001';
  end if;

  update public.demandas
     set pre_documento = p_tipo,
         pre_documento_em = case when p_tipo is null then null else now() end,
         pre_documento_por = case when p_tipo is null then null else auth.uid() end,
         documento_veiculo = coalesce(p_tipo, documento_veiculo)
   where id = p_demanda
  returning * into d;
  if p_tipo is not null then
    update public.veiculos set documento_veiculo = p_tipo where id = d.veiculo_id;
  end if;
  return d;
end;
$$;

revoke all on function public.registrar_pre_documento(uuid, public.documento_veiculo) from public, anon;
grant execute on function public.registrar_pre_documento(uuid, public.documento_veiculo) to authenticated;

-- Faturou com o documento já feito: pula "A preparar". Roda depois de
-- trg_demanda_eventos_etapa (os gatilhos disparam em ordem alfabética).
create or replace function public.demanda_eventos_pre_documento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.demandas;
begin
  if new.para_status <> 'faturada' then
    return null;
  end if;
  select * into d from public.demandas where id = new.demanda_id;
  if d.pre_documento is null or d.etapa_documento is distinct from 'a_preparar' then
    return null;
  end if;
  update public.demandas set etapa_documento = 'aguardando', etapa_desde = now() where id = d.id;
  insert into public.demanda_etapas (demanda_id, de_etapa, para_etapa, autor_id, comentario)
  values (d.id, 'a_preparar', 'aguardando', new.autor_id,
          case d.pre_documento when 'dut_verde' then 'Acordo feito antes da NF' else 'Requerimento feito antes da NF' end);
  return null;
end;
$$;

create trigger trg_demanda_eventos_pre_documento
  after insert on public.demanda_eventos
  for each row execute function public.demanda_eventos_pre_documento();
