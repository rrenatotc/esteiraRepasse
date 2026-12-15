// Documentos da demanda: o banco registra, o processo principal mexe nos
// arquivos. Aqui as duas pontas se encontram.
import type { Json } from '@shared/database.types'
import {
  mimeParaEnvio,
  nomeArquivoPadrao,
  pastaDoCarro,
  ROTULO_DOCUMENTO,
  type ArquivoLido,
  type BasePasta,
  type DocumentoVeiculo,
  type EtapaDocumento,
  type LeituraPdf,
  type TipoDocumento
} from '@shared/documentos'
import { placaParaMercosul } from '@shared/placa'
import { CODIGO_DEMANDA, type Demanda, type Tabela } from '@shared/tipos'
import { ROTULO_STATUS } from '@renderer/components/Status'
import { mensagemErro } from '@renderer/lib/erros'
import { supabase } from '@renderer/lib/supabase'

export type Documento = Tabela<'demanda_documentos'> & { tipo: TipoDocumento }
export type EtapaHistorico = Tabela<'demanda_etapas'> & { autor: { nome: string } | null }
export type Empresa = Tabela<'empresas_acordo'>
export type Modelo = Tabela<'modelos_documento'>

const SELECT_PROCESSO = `
  *,
  lojista:lojistas(*),
  loja:lojas(id, codigo, nome, empresa:empresas_acordo(*)),
  veiculo:veiculos(chassi, renavam, marca, modelo)
`

/** Demanda com tudo o que a pasta do carro e os documentos gerados precisam. */
export type Processo = Demanda & {
  lojista: Tabela<'lojistas'> | null
  loja: (Pick<Tabela<'lojas'>, 'id' | 'codigo' | 'nome'> & { empresa: Empresa | null }) | null
  veiculo: Pick<Tabela<'veiculos'>, 'chassi' | 'renavam' | 'marca' | 'modelo'> | null
}

export async function buscarProcesso(id: string): Promise<Processo> {
  const { data, error } = await supabase
    .from('demandas')
    .select(SELECT_PROCESSO)
    .eq('id', id)
    .single()
  if (error) throw error
  return data as unknown as Processo
}

/** Vendas com proposta e ainda sem NF: a documentação já pode adiantar o acordo/requerimento. */
export async function listarAntesDaNf(): Promise<Processo[]> {
  const { data, error } = await supabase
    .from('demandas')
    .select(SELECT_PROCESSO)
    .in('status', ['em_proposta', 'proposta_emitida'])
    .is('etapa_documento', null)
    .order('created_at', { ascending: true })
    .limit(500)
  if (error) throw error
  return data as unknown as Processo[]
}

/** Marca (ou desmarca, com null) o acordo/requerimento feito antes da NF. */
export async function registrarPreDocumento(id: string, tipo: DocumentoVeiculo | null): Promise<void> {
  const { error } = await supabase.rpc('registrar_pre_documento', { p_demanda: id, p_tipo: tipo })
  if (error) throw error
}

/** Demandas já faturadas que ainda não foram entregues (a aba Documentos). */
export async function listarProcessos(): Promise<Processo[]> {
  const { data, error } = await supabase
    .from('demandas')
    .select(SELECT_PROCESSO)
    .not('etapa_documento', 'is', null)
    .neq('etapa_documento', 'entregue')
    .neq('status', 'cancelada')
    .order('etapa_desde', { ascending: true })
    .limit(500)
  if (error) throw error
  return data as unknown as Processo[]
}

export async function listarDocumentos(demandaId: string): Promise<Documento[]> {
  const { data, error } = await supabase
    .from('demanda_documentos')
    .select('*')
    .eq('demanda_id', demandaId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data as Documento[]
}

export async function listarEtapas(demandaId: string): Promise<EtapaHistorico[]> {
  const { data, error } = await supabase
    .from('demanda_etapas')
    .select('*, autor:perfis(nome)')
    .eq('demanda_id', demandaId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as unknown as EtapaHistorico[]
}

export async function registrarDocumento(p: {
  demanda: string
  tipo: TipoDocumento
  numero?: string | null
  data?: string | null
  arquivo?: string | null
  dados?: Record<string, unknown>
}): Promise<Documento> {
  const { data, error } = await supabase.rpc('registrar_documento', {
    p_demanda: p.demanda,
    p_tipo: p.tipo,
    p_numero: p.numero ?? undefined,
    p_data: p.data ?? undefined,
    p_arquivo: p.arquivo ?? undefined,
    p_dados: (p.dados ?? {}) as Json
  })
  if (error) throw error
  return data as Documento
}

export async function definirDocumentoVeiculo(
  demanda: string,
  tipo: DocumentoVeiculo
): Promise<Demanda> {
  const { data, error } = await supabase.rpc('definir_documento_veiculo', {
    p_demanda: demanda,
    p_tipo: tipo
  })
  if (error) throw error
  return data
}

/** Observação do processo (o que travou). Texto vazio limpa. */
export async function anotarProcesso(demanda: string, texto: string): Promise<Demanda> {
  const { data, error } = await supabase.rpc('anotar_processo', { p_demanda: demanda, p_texto: texto })
  if (error) throw error
  return data
}

export async function avancarEtapa(
  demanda: string,
  para: EtapaDocumento,
  comentario?: string
): Promise<Demanda> {
  const { data, error } = await supabase.rpc('avancar_etapa', {
    p_demanda: demanda,
    p_para: para,
    p_comentario: comentario
  })
  if (error) throw error
  return data
}

type ParaPasta = Pick<Demanda, 'id' | 'pasta' | 'placa' | 'created_at'> & {
  lojista: Pick<Tabela<'lojistas'>, 'razao_social' | 'nome_fantasia'> | null
  loja: Pick<Tabela<'lojas'>, 'codigo' | 'nome'> | null
}

/** Pasta do carro (relativa à raiz do Repasse). Define na primeira vez; depois nunca muda. */
export async function garantirPasta(d: ParaPasta): Promise<string> {
  if (d.pasta) return d.pasta
  const sugerida = pastaDoCarro({
    vendidaEm: d.created_at,
    lojaCodigo: d.loja?.codigo ?? '',
    lojaNome: d.loja?.nome ?? '',
    placa: d.placa,
    lojista: d.lojista?.nome_fantasia?.trim() || d.lojista?.razao_social || ''
  })
  const { data, error } = await supabase.rpc('definir_pasta_demanda', {
    p_demanda: d.id,
    p_pasta: sugerida
  })
  if (error) throw error
  return data
}

/** Escolhe um arquivo, copia para a pasta do carro e registra. Null se cancelado. */
export async function anexarDocumento(
  d: ParaPasta,
  tipo: TipoDocumento,
  numero: string | null = null
): Promise<Documento | null> {
  const pasta = await garantirPasta(d)
  const arquivo = await window.esteira.documentos.anexar({ pasta, tipo, numero })
  if (!arquivo) return null
  return registrarDocumento({ demanda: d.id, tipo, numero, arquivo })
}

// PDFs da _Entrada ------------------------------------------------------------

const SELECT_CANDIDATA =
  'id, codigo, status, placa, pasta, created_at, numero_proposta, numero_nf, lojista:lojistas(razao_social, nome_fantasia), loja:lojas(codigo, nome)'

export type Candidata = ParaPasta & Pick<Demanda, 'codigo' | 'status' | 'numero_proposta' | 'numero_nf'>

/** Vendas abertas das placas lidas no PDF. */
export async function candidatasDasPlacas(placas: string[]): Promise<Candidata[]> {
  const busca = placas.map(placaParaMercosul).filter((p): p is string => !!p)
  if (busca.length === 0) return []
  const { data, error } = await supabase
    .from('demandas')
    .select(SELECT_CANDIDATA)
    .in('placa_busca', busca)
    .not('status', 'in', '(cancelada)')
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return data as unknown as Candidata[]
}

export async function buscarCandidata(id: string): Promise<Candidata> {
  const { data, error } = await supabase
    .from('demandas')
    .select(SELECT_CANDIDATA)
    .eq('id', id)
    .single()
  if (error) throw error
  return data as unknown as Candidata
}

/** O mesmo documento (tipo + número) já registrado numa dessas vendas, com arquivo. */
async function jaArquivado(
  demandas: string[],
  tipo: TipoDocumento,
  numero: string | null
): Promise<{ demanda_id: string; arquivo: string } | null> {
  if (!numero || demandas.length === 0) return null
  const { data, error } = await supabase
    .from('demanda_documentos')
    .select('demanda_id, arquivo')
    .in('demanda_id', demandas)
    .eq('tipo', tipo)
    .eq('numero', numero)
    .not('arquivo', 'is', null)
    .limit(1)
  if (error || !data?.[0]?.arquivo?.includes('/')) return null
  return data[0] as { demanda_id: string; arquivo: string }
}

/**
 * Motivos que se resolvem sozinhos quando a venda é lançada ou avança: a
 * Esteira tenta de novo a cada 5 minutos.
 */
export function motivoPassageiro(motivo: string | null): boolean {
  return (
    !!motivo &&
    (/Não há venda|ainda não foi faturada|ainda não tem proposta|não está esperando|registre a proposta antes|EBUSY|resource busy|fetch|network|rede/i.test(
      motivo
    ) ||
      /já tem a nota \D*$/.test(motivo.trim()))
  )
}

/** Só uma pessoa resolve: o PDF não tem texto ou não cita placa nenhuma. */
export function motivoDefinitivo(motivo: string | null): boolean {
  return !!motivo && /não tem texto|Não encontrei a placa|Não reconheci/.test(motivo)
}

const rotuloVenda = (c: Candidata): string =>
  `${CODIGO_DEMANDA(c.codigo)} (${ROTULO_STATUS[c.status].toLowerCase()})`

function dadosDaLeitura(l: LeituraPdf): Record<string, unknown> {
  return {
    comprador_documento: l.compradorDocumento,
    comprador_nome: l.compradorNome,
    emitente_cnpj: l.emitenteCnpj,
    emitente_nome: l.emitenteNome,
    chassi: l.chassi,
    renavam: l.renavam,
    veiculo: l.veiculo,
    endereco: l.endereco,
    bairro: l.bairro,
    cep: l.cep,
    cidade: l.cidade,
    uf: l.uf,
    loja: l.loja
  }
}

export type ResultadoArquivo =
  { tipo: 'arquivado'; demandaId: string; resumo: string } | { tipo: 'revisar'; motivo: string }

const semNumero = (n: string | null): boolean => !/\d/.test(n ?? '')
const ANTES_DA_PROPOSTA: Candidata['status'][] = ['nova', 'em_proposta', 'pendente']

/**
 * A venda do documento, entre as da placa (mais nova primeiro). Placa bate:
 * o carro é esse. Entre várias vendas da mesma placa, vale a que já tem esse
 * número, depois a que está esperando o documento, depois a mais nova.
 * Devolve o motivo quando o documento chegou cedo demais (vai entrar sozinho).
 */
export function escolherVenda(
  todas: Candidata[],
  tipo: TipoDocumento,
  numero: string | null
): { venda: Candidata } | { motivo: string } {
  const mesmoNumero = todas.find((c) =>
    tipo === 'proposta'
      ? !!numero && c.numero_proposta === numero
      : tipo === 'nota_fiscal'
        ? !!numero && c.numero_nf === numero
        : false
  )
  if (mesmoNumero) return { venda: mesmoNumero }
  const esperando = todas.filter((c) =>
    tipo === 'proposta'
      ? [...ANTES_DA_PROPOSTA, 'proposta_emitida'].includes(c.status)
      : tipo === 'nota_fiscal'
        ? c.status === 'proposta_emitida' ||
          (['faturada', 'concluida'].includes(c.status) && semNumero(c.numero_nf))
        : tipo === 'atpv'
          ? ['faturada', 'concluida'].includes(c.status)
          : true
  )
  if (esperando[0]) return { venda: esperando[0] }
  const placa = todas[0].placa
  // A nota chegou antes da proposta, ou a ATPV antes da nota: entra quando a venda andar.
  if (tipo === 'nota_fiscal' && todas.every((c) => ANTES_DA_PROPOSTA.includes(c.status)))
    return {
      motivo: `A venda ${rotuloVenda(todas[0])} da placa ${placa} ainda não tem proposta registrada.`
    }
  if (tipo === 'atpv' && todas.every((c) => [...ANTES_DA_PROPOSTA, 'proposta_emitida'].includes(c.status)))
    return { motivo: `A venda ${rotuloVenda(todas[0])} da placa ${placa} ainda não foi faturada.` }
  // Carro conhecido, documento fora de ordem (venda já concluída, outra nota...):
  // vai para a pasta da venda mais nova mesmo assim.
  return { venda: todas[0] }
}

/**
 * Decide o que fazer com um PDF lido. Quando a placa bate com uma venda, o
 * arquivo vai para a pasta do carro de qualquer jeito: se o documento não
 * puder mover o status (conflito, carro já liberado), fica registrado como
 * "outro" com o aviso. Só sobra para alguém o que não dá para saber de que
 * carro é. `escolha` é a decisão de alguém na tela de revisão.
 */
export async function processarArquivo(
  lido: ArquivoLido,
  escolha?: {
    demandaId: string
    tipo: TipoDocumento
    numero: string | null
    data: string | null
    ignorarComprador: boolean
  }
): Promise<ResultadoArquivo> {
  const { leitura } = lido
  let demanda: Candidata
  let tipo: TipoDocumento
  let numero: string | null
  let data: string | null
  let ignorarComprador: boolean

  if (escolha) {
    demanda = await buscarCandidata(escolha.demandaId)
    ;({ tipo, numero, data, ignorarComprador } = escolha)
  } else {
    if (leitura.semTexto)
      return {
        tipo: 'revisar',
        motivo: 'O PDF não tem texto (parece escaneado). Escolha a venda à mão.'
      }
    if (!leitura.tipo)
      return { tipo: 'revisar', motivo: 'Não reconheci como proposta nem como nota fiscal.' }
    if (leitura.placas.length === 0)
      return { tipo: 'revisar', motivo: 'Não encontrei a placa no documento.' }
    const todas = await candidatasDasPlacas(leitura.placas)
    // Cópia de um documento que já foi arquivado: substitui o arquivo e pronto.
    const repetido = await jaArquivado(
      todas.map((c) => c.id),
      leitura.tipo,
      leitura.numero
    )
    if (repetido) {
      const corte = repetido.arquivo.lastIndexOf('/')
      await window.esteira.documentos.arquivar({
        origem: lido.origem,
        arquivo: lido.arquivo,
        pasta: repetido.arquivo.slice(0, corte),
        nome: repetido.arquivo.slice(corte + 1)
      })
      const c = todas.find((t) => t.id === repetido.demanda_id)
      return {
        tipo: 'arquivado',
        demandaId: repetido.demanda_id,
        resumo: `${ROTULO_DOCUMENTO[leitura.tipo]} ${leitura.numero} · ${c?.placa ?? ''} (já estava arquivado)`
      }
    }
    if (todas.length === 0)
      return {
        tipo: 'revisar',
        motivo: `Não há venda na Esteira para a placa ${leitura.placas.join(', ')}. Entra sozinho quando a venda for lançada.`
      }
    const escolhida = escolherVenda(todas, leitura.tipo, leitura.numero)
    if ('motivo' in escolhida) return { tipo: 'revisar', motivo: escolhida.motivo }
    demanda = escolhida.venda
    tipo = leitura.tipo
    numero = leitura.numero
    data = leitura.data
    // A placa bate: o comprador diferente fica anotado, não trava.
    ignorarComprador = true
  }

  try {
    const pasta = await garantirPasta(demanda)
    const nome = nomeArquivoPadrao(tipo, numero, 'pdf')
    let aviso: string | null = null
    try {
      await registrarDocumento({
        demanda: demanda.id,
        tipo,
        numero,
        data,
        arquivo: `${pasta}/${nome}`,
        dados: { ...dadosDaLeitura(leitura), ...(ignorarComprador ? { ignorar_comprador: true } : {}) }
      })
    } catch (erro) {
      const msg = mensagemErro(erro)
      // Documento cedo demais: volta a tentar sozinho depois.
      if (motivoPassageiro(msg)) return { tipo: 'revisar', motivo: msg }
      // Carro certo, mas o documento não pode mexer no status: guarda assim mesmo.
      aviso = msg
      await registrarDocumento({
        demanda: demanda.id,
        tipo: 'outro',
        numero,
        data,
        arquivo: `${pasta}/${nome}`,
        dados: { ...dadosDaLeitura(leitura), tipo_lido: tipo, aviso: msg }
      })
    }
    await window.esteira.documentos.arquivar({
      origem: lido.origem,
      arquivo: lido.arquivo,
      pasta,
      nome
    })
    const comprador =
      ignorarComprador && leitura.compradorDocumento && !escolha
        ? ` (comprador da nota: ${leitura.compradorNome ?? leitura.compradorDocumento})`
        : ''
    return {
      tipo: 'arquivado',
      demandaId: demanda.id,
      resumo:
        `${[ROTULO_DOCUMENTO[tipo], numero].filter(Boolean).join(' ')} · ${demanda.placa}` +
        (aviso ? ` · guardado na pasta sem mudar a venda: ${aviso}` : comprador)
    }
  } catch (erro) {
    return { tipo: 'revisar', motivo: mensagemErro(erro) }
  }
}

// Empresas, modelos e lojista ---------------------------------------------------

export async function listarEmpresas(): Promise<Empresa[]> {
  const { data, error } = await supabase.from('empresas_acordo').select('*').order('razao_social')
  if (error) throw error
  return data
}

export async function salvarEmpresa(
  e: Pick<Empresa, 'razao_social' | 'cnpj' | 'procuradores' | 'cidade'> & { id?: number }
): Promise<void> {
  const campos = {
    razao_social: e.razao_social.trim(),
    cnpj: e.cnpj.trim(),
    procuradores: e.procuradores.trim(),
    cidade: e.cidade.trim()
  }
  const { error } = e.id
    ? await supabase.from('empresas_acordo').update(campos).eq('id', e.id)
    : await supabase.from('empresas_acordo').insert(campos)
  if (error) throw error
}

export async function definirEmpresaDaLoja(
  lojaId: number,
  empresaId: number | null
): Promise<void> {
  const { error } = await supabase
    .from('lojas')
    .update({ empresa_acordo_id: empresaId })
    .eq('id', lojaId)
  if (error) throw error
}

export async function listarLojasComEmpresa(): Promise<
  Pick<Tabela<'lojas'>, 'id' | 'codigo' | 'nome' | 'empresa_acordo_id'>[]
> {
  const { data, error } = await supabase
    .from('lojas')
    .select('id, codigo, nome, empresa_acordo_id')
    .eq('ativa', true)
    .order('codigo')
  if (error) throw error
  return data
}

export async function listarModelos(): Promise<Modelo[]> {
  const { data, error } = await supabase.from('modelos_documento').select('*').order('chave')
  if (error) throw error
  return data
}

export async function salvarModelo(chave: string, titulo: string, texto: string): Promise<void> {
  const { error } = await supabase
    .from('modelos_documento')
    .update({ titulo: titulo.trim(), texto })
    .eq('chave', chave)
  if (error) throw error
}

/** Guarda no cadastro o que foi corrigido na hora de gerar o documento. */
export async function atualizarLojista(
  id: string,
  campos: Partial<
    Pick<Tabela<'lojistas'>, 'endereco' | 'bairro' | 'cep' | 'cidade' | 'uf' | 'pasta_documentos'>
  >
): Promise<void> {
  const { error } = await supabase.from('lojistas').update(campos).eq('id', id)
  if (error) throw error
}

// Lote para o despachante ---------------------------------------------------------

export type Contato = Tabela<'contatos_processo'>

export async function listarContatos(): Promise<Contato[]> {
  const { data, error } = await supabase.from('contatos_processo').select('*').order('chave')
  if (error) throw error
  return data
}

export async function salvarContato(chave: string, nome: string, telefone: string): Promise<void> {
  const { error } = await supabase
    .from('contatos_processo')
    .update({ nome: nome.trim(), telefone: telefone.trim() || null })
    .eq('chave', chave)
  if (error) throw error
}

export interface ItemLote {
  demandaId: string
  placa: string
  /** Procuração encontrada (pasta do carro ou pasta de procurações), ou null. */
  arquivo: { base: BasePasta; caminho: string } | null
}

/** Primeira procuração enviável da placa: a anexada na pasta do carro, senão a da rede. */
export async function procuracaoDoProcesso(
  demandaId: string,
  placa: string
): Promise<ItemLote['arquivo']> {
  const docs = await listarDocumentos(demandaId)
  const anexada = [...docs]
    .reverse()
    .find((d) => d.tipo === 'procuracao_cliente' && d.arquivo && mimeParaEnvio(d.arquivo))
  if (anexada?.arquivo) return { base: 'repasse', caminho: anexada.arquivo }
  const naRede = (await window.esteira.documentos.procuracoes(placa)).find((c) => mimeParaEnvio(c))
  return naRede ? { base: 'procuracoes', caminho: naRede } : null
}

const nomeChave = (nome: string): string =>
  nome
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9.-]+/g, '-')
    .slice(-80)

/** Sobe as procurações ao bucket e põe o lote na fila do WhatsApp. Devolve quantos foram. */
export async function enviarLote(itens: ItemLote[], enviar: boolean): Promise<number> {
  const payload: { demanda_id: string; caminho?: string; nome?: string }[] = []
  for (const item of itens) {
    if (!enviar || !item.arquivo) {
      payload.push({ demanda_id: item.demandaId })
      continue
    }
    const arquivo = await window.esteira.documentos.ler(item.arquivo)
    const bytes = Uint8Array.from(atob(arquivo.base64), (c) => c.charCodeAt(0))
    const caminho = `procuracoes/${item.demandaId}/${Date.now()}-${nomeChave(arquivo.nome)}`
    const { error } = await supabase.storage
      .from('whatsapp-midia')
      .upload(caminho, bytes, { contentType: arquivo.mime, upsert: false })
    if (error) throw error
    const ext = arquivo.nome.slice(arquivo.nome.lastIndexOf('.'))
    payload.push({ demanda_id: item.demandaId, caminho, nome: `Procuração ${item.placa}${ext}` })
  }
  const { data, error } = await supabase.rpc('enviar_lote_procuracoes', {
    p_itens: payload as Json,
    p_enviar: enviar
  })
  if (error) throw error
  return data
}
