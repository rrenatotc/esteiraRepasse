-- 1.2.0
-- 1) Painel conta pela data da venda da Planilha (não mais pela data da NF):
--    "Este mês" bate com a aba Planilha. Mesmo formato de JSON, com
--    'faturadas' = vendas do período e 'com_nf' = quantas já têm NF.
-- 2) Anunciante: o registro da venda mandava anunciante nulo e apagava a loja
--    preenchida pelo trigger. Nulo no registro agora é ignorado, e as linhas
--    que ficaram sem anunciante recebem a loja da proposta.
-- 3) Tipo de venda: FUNCIONÁRIO e COTAÇÃO, além de GRUPO e PACOTE.

create or replace function public.indicadores_painel(p_inicio date, p_fim date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ini timestamptz := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  v_fim timestamptz := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';
  v_resultado jsonb;
begin
  if not public.pode_ver_painel() then
    raise exception 'Sessão expirada ou usuário inativo. Entre novamente.' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null or p_fim < p_inicio then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  with vendas as (
    select p.data_venda, p.valor_vendido, d.loja_proposta_id, d.created_at, d.status,
           (select min(e.created_at) from public.demanda_eventos e
             where e.demanda_id = d.id and e.para_status = 'faturada') as faturada_em
    from public.planilha_vendas p
    join public.demandas d on d.id = p.demanda_id
    where p.excluida_em is null
  ),
  periodo as (
    select * from vendas where data_venda between p_inicio and p_fim
  ),
  registradas as (
    select d.* from public.demandas d where d.created_at >= v_ini and d.created_at < v_fim
  ),
  meses as (
    select generate_series(date_trunc('month', p_fim) - interval '11 months', date_trunc('month', p_fim), interval '1 month')::date as mes
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', p_inicio, 'fim', p_fim),
    'registradas', (select count(*) from registradas),
    'canceladas', (select count(*) from registradas where status = 'cancelada'),
    'faturadas', (select count(*) from periodo),
    'com_nf', (select count(*) from periodo where status in ('faturada', 'concluida')),
    'valor_faturado', (select coalesce(sum(valor_vendido), 0) from periodo),
    'ticket_medio', (select round(avg(valor_vendido), 2) from periodo),
    'horas_ate_faturar', (select round(avg(extract(epoch from (faturada_em - created_at)) / 3600)::numeric, 1) from periodo where faturada_em is not null),
    'horas_uteis_ate_faturar', (select round(avg(public.horas_uteis_entre(created_at, faturada_em)), 1) from periodo where faturada_em is not null),
    'pendencias_abertas', (select count(*) from public.demandas where status = 'pendente'),
    'abertas_por_status', (
      select jsonb_object_agg(s, (select count(*) from public.demandas d where d.status = s::public.status_demanda))
      from unnest(array['nova', 'em_proposta', 'proposta_emitida', 'faturada', 'pendente']) s
    ),
    'por_loja', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'codigo', l.codigo,
        'nome', l.nome,
        'registradas', (select count(*) from registradas r where r.loja_proposta_id = l.id),
        'faturadas', (select count(*) from periodo v where v.loja_proposta_id = l.id),
        'valor_faturado', (select coalesce(sum(v.valor_vendido), 0) from periodo v where v.loja_proposta_id = l.id)
      ) order by l.codigo), '[]'::jsonb)
      from public.lojas l
      where l.ativa or exists (select 1 from periodo v where v.loja_proposta_id = l.id)
    ),
    'por_mes', (
      select jsonb_agg(jsonb_build_object(
        'mes', to_char(m.mes, 'YYYY-MM'),
        'faturadas', (select count(*) from vendas v where date_trunc('month', v.data_venda) = m.mes),
        'valor_faturado', (select coalesce(sum(v.valor_vendido), 0) from vendas v where date_trunc('month', v.data_venda) = m.mes)
      ) order by m.mes)
      from meses m
    )
  ) into v_resultado;

  return v_resultado;
end;
$$;

-- registrar_venda: anunciante nulo não sobrescreve a loja do trigger.
do $$
declare
  v_def text := pg_get_functiondef('public.registrar_venda(text, smallint, numeric, text, jsonb, uuid, jsonb, jsonb)'::regprocedure);
  v_novo text;
begin
  v_novo := replace(
    v_def,
    $old$where k in ('anunciante', 'fipe', 'valor_compra', 'classificacao', 'transf_margem', 'tipo_venda', 'repassador'))$old$,
    $new$where k in ('anunciante', 'fipe', 'valor_compra', 'classificacao', 'transf_margem', 'tipo_venda', 'repassador')
         and not (k = 'anunciante' and nullif(btrim(v #>> '{}'), '') is null))$new$
  );
  if v_novo = v_def then
    raise exception 'Não foi possível atualizar registrar_venda';
  end if;
  execute v_novo;
end;
$$;

-- editar_linha_planilha: novos tipos de venda.
do $$
declare
  v_def text := pg_get_functiondef('public.editar_linha_planilha(uuid, jsonb)'::regprocedure);
  v_novo text;
begin
  v_novo := replace(
    replace(
      v_def,
      $old$v_texto not in ('GRUPO', 'PACOTE')$old$,
      $new$v_texto not in ('GRUPO', 'PACOTE', 'FUNCIONÁRIO', 'COTAÇÃO')$new$
    ),
    $old$'Tipo de venda deve ser GRUPO ou PACOTE.'$old$,
    $new$'Tipo de venda deve ser GRUPO, PACOTE, FUNCIONÁRIO ou COTAÇÃO.'$new$
  );
  if position('COTAÇÃO' in v_novo) = 0 then
    raise exception 'Não foi possível atualizar editar_linha_planilha';
  end if;
  execute v_novo;
end;
$$;

-- Linhas que perderam o anunciante: loja da proposta.
update public.planilha_vendas p
set anunciante = upper(lj.nome)
from public.demandas d
join public.lojas lj on lj.id = d.loja_proposta_id
where d.id = p.demanda_id and p.anunciante is null;
