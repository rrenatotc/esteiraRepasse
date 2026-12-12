-- 1.4.0: o processo anda pelos documentos.
-- 1) Documentos de cada demanda (proposta, nota, ATPV...). O arquivo fica na
--    pasta do carro, na rede; aqui fica só o registro. Proposta e nota lidas
--    do PDF movem o status sozinhas.
-- 2) Documento do veículo (digital ou DUT verde), endereço do lojista e
--    empresa procuradora: o que o acordo e o requerimento precisam.
-- 3) Etapa pós-nota (Léo, lojista, Jorge, cartório) com histórico próprio.
--    O status principal não muda: "Entregue" conclui a demanda.

-- Tipos -----------------------------------------------------------------
create type public.documento_veiculo as enum ('digital', 'dut_verde');

create type public.etapa_documento as enum (
  'a_preparar',
  -- documento digital
  'requerimento_entregue', 'procuracao_enviada', 'atpv_emitida', 'com_lojista', 'assinada', 'com_jorge', 'devolvida',
  -- DUT verde
  'acordo_com_lojista', 'acordo_assinado', 'cartorio',
  'entregue'
);

create or replace function public.rotulo_etapa(p public.etapa_documento)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p
    when 'a_preparar' then 'A preparar'
    when 'requerimento_entregue' then 'Requerimento com o despachante'
    when 'procuracao_enviada' then 'Procuração enviada ao despachante'
    when 'atpv_emitida' then 'ATPV emitida'
    when 'com_lojista' then 'ATPV com o lojista'
    when 'assinada' then 'ATPV assinada pelo lojista'
    when 'com_jorge' then 'ATPV com a diretoria'
    when 'devolvida' then 'ATPV devolvida ao lojista'
    when 'acordo_com_lojista' then 'Acordo com o lojista'
    when 'acordo_assinado' then 'Acordo assinado'
    when 'cartorio' then 'No cartório'
    when 'entregue' then 'Entregue'
  end
$$;

-- Veículo, lojista e empresa --------------------------------------------
alter table public.veiculos
  add column documento_veiculo public.documento_veiculo,
  add column renavam text;

alter table public.lojistas
  add column endereco text,
  add column bairro text,
  add column cep text,
  add column pasta_documentos text;   -- nome da pasta em "documentos lojistas"

-- Quem recebe a procuração de acordo: muda conforme a empresa que vendeu.
create table public.empresas_acordo (
  id smallint generated always as identity primary key,
  razao_social text not null check (btrim(razao_social) <> ''),
  cnpj text not null,
  procuradores text not null default '',   -- "ou FULANA cadastrada no CPF sob n° ... ou ..."
  cidade text not null default 'Novo Hamburgo',
  created_at timestamptz not null default now()
);

insert into public.empresas_acordo (razao_social, cnpj, procuradores, cidade) values (
  'CARBURGO VEICULOS LTDA',
  '91.667.618/0009-12',
  'ou MARCIA ALICE KLEIN cadastrada no CPF sob n° 223.963.730-72 ou LUIZ ROBERTO DE SOUZA PETERSEN RG 8009212211 CPF 264.786.250-87',
  'Novo Hamburgo'
);

alter table public.lojas add column empresa_acordo_id smallint references public.empresas_acordo;
update public.lojas set empresa_acordo_id = (select id from public.empresas_acordo limit 1) where codigo like '2.%';

-- Textos dos documentos gerados, editáveis pelo repasse.
create table public.modelos_documento (
  chave text primary key check (chave in ('acordo', 'requerimento')),
  titulo text not null,
  texto text not null,
  updated_at timestamptz not null default now()
);

insert into public.modelos_documento (chave, titulo, texto) values
(
  'acordo',
  'P R O C U R A Ç Ã O',
  E'Por este instrumento particular de procuração {{lojista}} cadastrado no {{tipo_documento}}: {{documento}}. Residente na cidade de {{cidade}} na {{endereco}} BAIRRO: {{bairro}}.\n\n'
  || E'Dados pelos quais me responsabilizo civil e criminalmente, nomeio e constituo meu bastante procurador {{empresa}}, cadastrada no CNPJ {{empresa_cnpj}} {{procuradores}} com endereço na cidade de {{empresa_cidade}}/RS, com poderes individuais para o fim específico de assinar o de acordo, GRT para comunicação de venda e transferência do veículo de marca {{veiculo}}, placa {{placa}}, chassi {{chassi}}, bem como receber os documentos definitivos enviados pelo Detran/RS.\n\n'
  || E'{{empresa_cidade}}, {{data}}\n\n'
  || E'Assinatura do adquirente do veículo:\n\n\n'
  || E'{{lojista}}'
),
(
  'requerimento',
  'REQUERIMENTO DE PREENCHIMENTO DA ATPV-e',
  -- Quem requer é o proprietário anterior (o cliente que vendeu o carro à loja).
  E'Eu, {{proprietario}} CPF/CNPJ: {{proprietario_documento}} requeiro ao DETRAN/RS, o preenchimento da ATPV-e, relativo ao veículo {{veiculo}} placa {{placa}} chassi {{chassi}}.\n\n'
  || E'PROPRIETÁRIO VENDEDOR\n'
  || E'E-MAIL: {{email_vendedor}}\n\n'
  || E'IDENTIFICAÇÃO DO ADQUIRENTE\n'
  || E'CPF/CNPJ: {{documento}}\n'
  || E'NOME: {{lojista}}\n'
  || E'E-MAIL: {{lojista_email}}\n\n'
  || E'ENDEREÇO DO ADQUIRENTE\n'
  || E'CEP: {{cep}}   UF: {{uf}}   MUNICÍPIO: {{cidade}}\n'
  || E'LOGRADOURO: {{endereco}}\n'
  || E'COMPLEMENTO: {{complemento}}   BAIRRO: {{bairro}}\n\n'
  || E'VALOR: {{valor}}\n\n'
  || E'DECLARO QUE LI, ESTOU DE ACORDO E SOU RESPONSÁVEL PELAS INFORMAÇÕES ACIMA.\n\n'
  || E'Data: {{data_curta}}\n\n\n'
  || E'ASSINATURA DO VENDEDOR/REPRESENTANTE LEGAL'
);

-- Demanda ---------------------------------------------------------------
alter table public.demandas
  add column documento_veiculo public.documento_veiculo,
  add column etapa_documento public.etapa_documento,
  add column etapa_desde timestamptz,
  add column pasta text;   -- pasta do carro, relativa à raiz do Repasse na rede

create index ix_demandas_etapa on public.demandas (etapa_documento, etapa_desde)
  where etapa_documento is not null and etapa_documento <> 'entregue';

-- A demanda nasce com o tipo de documento já registrado no estoque.
create or replace function public.demandas_copiar_documento_veiculo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.documento_veiculo is null then
    select v.documento_veiculo into new.documento_veiculo from public.veiculos v where v.id = new.veiculo_id;
  end if;
  return new;
end;
$$;

create trigger trg_demandas_30_documento_veiculo
  before insert on public.demandas
  for each row execute function public.demandas_copiar_documento_veiculo();

-- Documentos ------------------------------------------------------------
create table public.demanda_documentos (
  id uuid primary key default gen_random_uuid(),
  demanda_id uuid not null references public.demandas on delete restrict,
  tipo text not null check (tipo in (
    'proposta', 'comprovante', 'nota_fiscal', 'procuracao_cliente', 'contrato_social',
    'requerimento', 'acordo', 'acordo_assinado', 'atpv', 'atpv_assinada', 'outro'
  )),
  numero text,
  data_documento date,
  arquivo text,                       -- caminho relativo à raiz do Repasse
  dados jsonb not null default '{}'::jsonb,
  autor_id uuid not null references public.perfis,
  created_at timestamptz not null default now()
);
create index ix_demanda_documentos_demanda on public.demanda_documentos (demanda_id, created_at);
create unique index uq_demanda_documentos_arquivo on public.demanda_documentos (demanda_id, arquivo) where arquivo is not null;

-- Histórico das etapas --------------------------------------------------
create table public.demanda_etapas (
  id bigint generated always as identity primary key,
  demanda_id uuid not null references public.demandas on delete restrict,
  de_etapa public.etapa_documento,
  para_etapa public.etapa_documento not null,
  autor_id uuid not null references public.perfis,
  comentario text,
  created_at timestamptz not null default now()
);
create index ix_demanda_etapas_demanda on public.demanda_etapas (demanda_id, created_at);

create trigger trg_demanda_etapas_imutavel
  before update or delete on public.demanda_etapas
  for each row execute function public.demanda_eventos_imutavel();

-- Faturou: começa a etapa pós-nota. Concluiu pela Fila: a etapa encerra junto.
create or replace function public.demanda_eventos_etapa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_de public.etapa_documento;
begin
  if new.para_status = 'faturada' then
    update public.demandas set etapa_documento = 'a_preparar', etapa_desde = now()
    where id = new.demanda_id and etapa_documento is null;
    if found then
      insert into public.demanda_etapas (demanda_id, de_etapa, para_etapa, autor_id)
      values (new.demanda_id, null, 'a_preparar', new.autor_id);
    end if;
  elsif new.para_status = 'concluida' then
    select etapa_documento into v_de from public.demandas where id = new.demanda_id;
    if v_de is not null and v_de <> 'entregue' then
      update public.demandas set etapa_documento = 'entregue', etapa_desde = now() where id = new.demanda_id;
      insert into public.demanda_etapas (demanda_id, de_etapa, para_etapa, autor_id, comentario)
      values (new.demanda_id, v_de, 'entregue', new.autor_id, 'Concluída pela fila');
    end if;
  end if;
  return null;
end;
$$;

create trigger trg_demanda_eventos_etapa
  after insert on public.demanda_eventos
  for each row execute function public.demanda_eventos_etapa();

-- Sequência de etapas de cada tipo de documento.
create or replace function public.etapas_do_documento(p public.documento_veiculo)
returns public.etapa_documento[]
language sql
immutable
set search_path = ''
as $$
  select case p
    when 'digital' then array[
      'a_preparar', 'requerimento_entregue', 'procuracao_enviada', 'atpv_emitida',
      'com_lojista', 'assinada', 'com_jorge', 'devolvida', 'entregue'
    ]::public.etapa_documento[]
    when 'dut_verde' then array[
      'a_preparar', 'acordo_com_lojista', 'acordo_assinado', 'cartorio', 'entregue'
    ]::public.etapa_documento[]
  end
$$;

-- Repasse diz se o documento é digital ou DUT verde. Depois que o processo
-- saiu de "A preparar" o caminho já foi escolhido: não troca mais.
create or replace function public.definir_documento_veiculo(p_demanda uuid, p_tipo public.documento_veiculo)
returns public.demandas
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.demandas;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse define o tipo de documento.' using errcode = '42501';
  end if;
  select * into d from public.demandas where id = p_demanda for update;
  if not found then
    raise exception 'Demanda não encontrada.' using errcode = 'P0002';
  end if;
  if d.etapa_documento is not null and d.etapa_documento <> 'a_preparar' and d.documento_veiculo is distinct from p_tipo then
    raise exception 'O processo já está em "%". Volte para "A preparar" antes de trocar o tipo de documento.',
      public.rotulo_etapa(d.etapa_documento) using errcode = 'P0001';
  end if;
  update public.demandas set documento_veiculo = p_tipo where id = p_demanda returning * into d;
  update public.veiculos set documento_veiculo = p_tipo where id = d.veiculo_id;
  return d;
end;
$$;

-- Única porta para mudar a etapa. Avança um passo; voltar exige o motivo.
create or replace function public.avancar_etapa(p_demanda uuid, p_para public.etapa_documento, p_comentario text default null)
returns public.demandas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_comentario text := nullif(btrim(p_comentario), '');
  v_seq public.etapa_documento[];
  v_de public.etapa_documento;
  v_pos_de int;
  v_pos_para int;
  d public.demandas;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse muda a etapa dos documentos.' using errcode = '42501';
  end if;
  select * into d from public.demandas where id = p_demanda for update;
  if not found then
    raise exception 'Demanda não encontrada.' using errcode = 'P0002';
  end if;
  if d.etapa_documento is null then
    raise exception 'A demanda % ainda não foi faturada.', public.codigo_demanda(d.codigo) using errcode = 'P0001';
  end if;
  if d.documento_veiculo is null then
    raise exception 'Diga antes se o documento é digital ou DUT verde.' using errcode = '23502';
  end if;
  v_de := d.etapa_documento;
  v_seq := public.etapas_do_documento(d.documento_veiculo);
  v_pos_de := array_position(v_seq, v_de);
  v_pos_para := array_position(v_seq, p_para);
  if v_pos_para is null or v_pos_de is null then
    raise exception 'A etapa "%" não existe para esse tipo de documento.', public.rotulo_etapa(p_para) using errcode = 'P0001';
  end if;
  if v_de = 'entregue' then
    raise exception 'O processo já foi entregue.' using errcode = 'P0001';
  end if;
  if v_pos_para = v_pos_de then
    return d;
  end if;
  if v_pos_para > v_pos_de + 1 then
    raise exception 'Não dá para pular de "%" para "%".', public.rotulo_etapa(v_de), public.rotulo_etapa(p_para)
      using errcode = 'P0001';
  end if;
  if v_pos_para < v_pos_de and v_comentario is null then
    raise exception 'Informe o motivo para voltar a etapa.' using errcode = '23502';
  end if;

  update public.demandas set etapa_documento = p_para, etapa_desde = now() where id = p_demanda returning * into d;
  insert into public.demanda_etapas (demanda_id, de_etapa, para_etapa, autor_id, comentario)
  values (p_demanda, v_de, p_para, v_uid, v_comentario);

  if p_para = 'entregue' and d.status = 'faturada' then
    d := public.avancar_status(p_demanda, 'concluida');
  end if;
  return d;
end;
$$;

-- Pasta do carro: quem chega primeiro define; os outros PCs usam a mesma.
create or replace function public.definir_pasta_demanda(p_demanda uuid, p_pasta text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pasta text;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse organiza a pasta do carro.' using errcode = '42501';
  end if;
  if nullif(btrim(p_pasta), '') is null or p_pasta ~ '(^|[\\/])\.\.([\\/]|$)' or p_pasta ~ '^([\\/]|[A-Za-z]:)' then
    raise exception 'Caminho de pasta inválido.' using errcode = '22023';
  end if;
  update public.demandas set pasta = coalesce(pasta, btrim(p_pasta)) where id = p_demanda returning pasta into v_pasta;
  if not found then
    raise exception 'Demanda não encontrada.' using errcode = 'P0002';
  end if;
  return v_pasta;
end;
$$;

-- Registra um documento. Proposta e nota movem o status (assumindo a demanda
-- se ainda estiver nova). Repetir o mesmo documento não duplica nada.
-- p_dados (lido do PDF): comprador_documento, renavam, chassi, endereco,
-- bairro, cep, cidade, uf; ignorar_comprador = true quando alguém conferiu.
create or replace function public.registrar_documento(
  p_demanda uuid,
  p_tipo text,
  p_numero text default null,
  p_data date default null,
  p_arquivo text default null,
  p_dados jsonb default '{}'::jsonb
)
returns public.demanda_documentos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_numero text := nullif(btrim(p_numero), '');
  v_arquivo text := nullif(btrim(p_arquivo), '');
  v_dados jsonb := coalesce(p_dados, '{}'::jsonb);
  v_comprador text := public.normalizar_documento(v_dados ->> 'comprador_documento');
  d public.demandas;
  l public.lojistas;
  doc public.demanda_documentos;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse registra documentos.' using errcode = '42501';
  end if;
  select * into d from public.demandas where id = p_demanda for update;
  if not found then
    raise exception 'Demanda não encontrada.' using errcode = 'P0002';
  end if;
  select * into l from public.lojistas where id = d.lojista_id;

  if p_tipo in ('proposta', 'nota_fiscal') then
    if v_numero is null then
      raise exception 'Não encontrei o número do documento.' using errcode = '23502';
    end if;
    if p_data is null then
      raise exception 'Não encontrei a data de emissão do documento.' using errcode = '23502';
    end if;
    if nullif(v_comprador, '') is not null and v_comprador <> l.documento
       and coalesce((v_dados ->> 'ignorar_comprador')::boolean, false) is not true then
      raise exception 'O documento está em nome de outro comprador (%). A venda % é de %.',
        v_dados ->> 'comprador_documento', public.codigo_demanda(d.codigo), l.razao_social
        using errcode = 'P0001';
    end if;
  end if;

  if p_tipo = 'proposta' then
    if d.status in ('proposta_emitida', 'faturada', 'concluida') then
      if d.numero_proposta <> v_numero then
        raise exception 'A demanda % já tem a proposta %.', public.codigo_demanda(d.codigo), d.numero_proposta
          using errcode = 'P0001';
      end if;
    elsif d.status in ('nova', 'em_proposta') then
      if d.status = 'nova' then
        perform public.avancar_status(p_demanda, 'em_proposta');
      end if;
      perform public.avancar_status(
        p_demanda, 'proposta_emitida',
        jsonb_build_object('numero_proposta', v_numero, 'data_emissao_proposta', p_data)
      );
    else
      raise exception 'A demanda % está %: não dá para registrar a proposta.',
        public.codigo_demanda(d.codigo), lower(public.rotulo_status(d.status)) using errcode = 'P0001';
    end if;

  elsif p_tipo = 'nota_fiscal' then
    if d.status in ('faturada', 'concluida') then
      if d.numero_nf <> v_numero then
        raise exception 'A demanda % já tem a nota %.', public.codigo_demanda(d.codigo), d.numero_nf
          using errcode = 'P0001';
      end if;
    elsif d.status = 'proposta_emitida' then
      perform public.avancar_status(
        p_demanda, 'faturada',
        jsonb_build_object('numero_nf', v_numero, 'data_emissao_nf', p_data)
      );
    else
      raise exception 'A demanda % está %: registre a proposta antes da nota.',
        public.codigo_demanda(d.codigo), lower(public.rotulo_status(d.status)) using errcode = 'P0001';
    end if;

    -- A nota traz o que o acordo precisa. Só completa o que estiver vazio.
    update public.veiculos
    set renavam = coalesce(renavam, nullif(btrim(v_dados ->> 'renavam'), '')),
        chassi = coalesce(chassi, nullif(btrim(v_dados ->> 'chassi'), ''))
    where id = d.veiculo_id;
    if nullif(v_comprador, '') is null or v_comprador = l.documento then
      update public.lojistas
      set endereco = coalesce(endereco, nullif(btrim(v_dados ->> 'endereco'), '')),
          bairro = coalesce(bairro, nullif(btrim(v_dados ->> 'bairro'), '')),
          cep = coalesce(cep, nullif(btrim(v_dados ->> 'cep'), '')),
          cidade = coalesce(cidade, nullif(btrim(v_dados ->> 'cidade'), '')),
          uf = coalesce(uf, nullif(upper(btrim(v_dados ->> 'uf')), ''))
      where id = l.id;
    end if;
  end if;

  -- Mesmo documento de novo (arquivo salvo duas vezes): atualiza o registro.
  select * into doc from public.demanda_documentos x
  where x.demanda_id = p_demanda and x.tipo = p_tipo
    and (
      (p_tipo in ('proposta', 'nota_fiscal') and x.numero = v_numero)
      or (v_arquivo is not null and x.arquivo = v_arquivo)
    )
  limit 1;
  if found then
    update public.demanda_documentos
    set arquivo = coalesce(v_arquivo, arquivo), dados = dados || (v_dados - 'ignorar_comprador')
    where id = doc.id
    returning * into doc;
    return doc;
  end if;

  insert into public.demanda_documentos (demanda_id, tipo, numero, data_documento, arquivo, dados, autor_id)
  values (p_demanda, p_tipo, v_numero, p_data, v_arquivo, v_dados - 'ignorar_comprador', v_uid)
  returning * into doc;
  return doc;
end;
$$;

-- Consulta pública: mostra também as etapas depois da nota ---------------
create or replace function public.consultar_placa_publica(p_placa text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'placa', d.placa,
    'marca', d.veiculo_snapshot ->> 'marca',
    'modelo', d.veiculo_snapshot ->> 'modelo',
    'status', d.status,
    'loja', jsonb_build_object('codigo', l.codigo, 'nome', l.nome),
    'numero_proposta', d.numero_proposta,
    'data_emissao_proposta', d.data_emissao_proposta,
    'numero_nf', d.numero_nf,
    'data_emissao_nf', d.data_emissao_nf,
    'documento_veiculo', d.documento_veiculo,
    'etapa', d.etapa_documento,
    'linha_do_tempo', (
      select coalesce(jsonb_agg(jsonb_build_object('status', e.para_status, 'em', e.created_at) order by e.created_at, e.id), '[]'::jsonb)
      from public.demanda_eventos e
      where e.demanda_id = d.id
    ),
    'etapas', (
      select coalesce(jsonb_agg(jsonb_build_object('etapa', t.para_etapa, 'em', t.created_at) order by t.created_at, t.id), '[]'::jsonb)
      from public.demanda_etapas t
      where t.demanda_id = d.id
    )
  )
  from public.demandas d
  join public.lojas l on l.id = d.loja_proposta_id
  where d.placa_busca = public.placa_para_mercosul(p_placa)
  order by d.created_at desc
  limit 1
$$;

-- Permissões ------------------------------------------------------------
alter table public.demanda_documentos enable row level security;
alter table public.demanda_etapas enable row level security;
alter table public.empresas_acordo enable row level security;
alter table public.modelos_documento enable row level security;
revoke all on public.demanda_documentos, public.demanda_etapas, public.empresas_acordo, public.modelos_documento
  from anon, authenticated;

grant select on public.demanda_documentos, public.demanda_etapas, public.empresas_acordo, public.modelos_documento
  to authenticated;
grant insert, update, delete on public.empresas_acordo to authenticated;
grant update (titulo, texto) on public.modelos_documento to authenticated;
-- A policy de update de lojistas e de veículos já é só do repasse.
grant update (endereco, bairro, cep, pasta_documentos) on public.lojistas to authenticated;
grant update (documento_veiculo, renavam) on public.veiculos to authenticated;

-- Leitura segue a demanda (vendedor vê os das próprias vendas).
create policy demanda_documentos_select on public.demanda_documentos
  for select to authenticated
  using (exists (select 1 from public.demandas d where d.id = demanda_id));

create policy demanda_etapas_select on public.demanda_etapas
  for select to authenticated
  using (exists (select 1 from public.demandas d where d.id = demanda_id));

create policy empresas_acordo_select on public.empresas_acordo
  for select to authenticated
  using (public.papel_atual() is not null);

create policy empresas_acordo_escrita on public.empresas_acordo
  for all to authenticated
  using (public.papel_atual() = 'repasse')
  with check (public.papel_atual() = 'repasse');

create policy modelos_documento_select on public.modelos_documento
  for select to authenticated
  using (public.papel_atual() is not null);

create policy modelos_documento_update on public.modelos_documento
  for update to authenticated
  using (public.papel_atual() = 'repasse')
  with check (public.papel_atual() = 'repasse');

create trigger trg_modelos_documento_updated_at
  before update on public.modelos_documento
  for each row execute function public.set_updated_at();

revoke execute on function
  public.rotulo_etapa(public.etapa_documento),
  public.etapas_do_documento(public.documento_veiculo),
  public.demandas_copiar_documento_veiculo(),
  public.demanda_eventos_etapa(),
  public.definir_documento_veiculo(uuid, public.documento_veiculo),
  public.avancar_etapa(uuid, public.etapa_documento, text),
  public.definir_pasta_demanda(uuid, text),
  public.registrar_documento(uuid, text, text, date, text, jsonb)
from public, anon, authenticated;
revoke execute on function public.consultar_placa_publica(text) from public, anon, authenticated;
grant execute on function public.consultar_placa_publica(text) to service_role;

grant execute on function
  public.rotulo_etapa(public.etapa_documento),
  public.etapas_do_documento(public.documento_veiculo),
  public.definir_documento_veiculo(uuid, public.documento_veiculo),
  public.avancar_etapa(uuid, public.etapa_documento, text),
  public.definir_pasta_demanda(uuid, text),
  public.registrar_documento(uuid, text, text, date, text, jsonb)
to authenticated;

alter publication supabase_realtime add table public.demanda_documentos;
