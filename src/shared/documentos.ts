// Leitura dos PDFs do Bravos/Linx (proposta e DANFE), nomes da pasta do carro
// e etapas pós-nota. Puro: usado no main, no renderer e nos testes.

export type TipoPdf = 'proposta' | 'nota_fiscal' | 'atpv'

export type TipoDocumento =
  | 'proposta'
  | 'comprovante'
  | 'nota_fiscal'
  | 'procuracao_cliente'
  | 'contrato_social'
  | 'requerimento'
  | 'acordo'
  | 'acordo_assinado'
  | 'atpv'
  | 'atpv_assinada'
  | 'outro'

export const ROTULO_DOCUMENTO: Record<TipoDocumento, string> = {
  proposta: 'Proposta',
  comprovante: 'Comprovante',
  nota_fiscal: 'Nota fiscal',
  procuracao_cliente: 'Procuração do cliente',
  contrato_social: 'Contrato social',
  requerimento: 'Requerimento ATPV',
  acordo: 'Acordo',
  acordo_assinado: 'Acordo assinado',
  atpv: 'ATPV',
  atpv_assinada: 'ATPV assinada',
  outro: 'Outro'
}

/** O que foi possível ler de um PDF. Campos não encontrados ficam null. */
export interface LeituraPdf {
  tipo: TipoPdf | null
  /** PDF escaneado (imagem): não há texto para ler. */
  semTexto: boolean
  /** Placas encontradas, sem repetição. Mais de uma: alguém escolhe. */
  placas: string[]
  chassi: string | null
  numero: string | null
  /** Data de emissão, AAAA-MM-DD. */
  data: string | null
  compradorNome: string | null
  compradorDocumento: string | null
  emitenteCnpj: string | null
  /** Só na nota: quem vendeu ("RECEBEMOS DE ... OS PRODUTOS"), sem o sufixo da filial. */
  emitenteNome: string | null
  renavam: string | null
  veiculo: string | null
  endereco: string | null
  bairro: string | null
  cep: string | null
  cidade: string | null
  uf: string | null
  /** Código da loja do repasse, ex.: "2.3". */
  loja: string | null
}

const PLACA = /(?<![A-Z0-9])[A-Z]{3}\d[A-Z0-9]\d{2}(?![A-Z0-9])/g
// Chassi (VIN): 17 caracteres, sem I, O e Q, com letras e números.
const CHASSI =
  /(?<![A-Z0-9])(?=[A-HJ-NPR-Z0-9]*[A-HJ-NPR-Z])(?=[A-HJ-NPR-Z0-9]*\d)[A-HJ-NPR-Z0-9]{17}(?![A-Z0-9])/g
const DATA = /(\d{2})\/(\d{2})\/(\d{4})/

function dataIso(br: string | undefined | null): string | null {
  const m = br ? DATA.exec(br) : null
  if (!m) return null
  const [, d, mes, a] = m
  const dia = Number(d)
  const nMes = Number(mes)
  if (dia < 1 || dia > 31 || nMes < 1 || nMes > 12) return null
  return `${a}-${mes}-${d}`
}

const limpo = (s: string | undefined | null): string | null => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim()
  return t || null
}

function unicos(lista: string[]): string[] {
  return [...new Set(lista)]
}

/** Linha logo depois de um rótulo do DANFE ("ENDEREÇO\nAV. X 172"). */
function linhaApos(texto: string, rotulo: RegExp): string | null {
  const m = new RegExp(`${rotulo.source}[ \\t]*\\n([^\\n]+)`, rotulo.flags.replace('g', '')).exec(
    texto
  )
  return limpo(m?.[1])
}

/** Renavam: "RENAVAM: 0119..." ou "RENAVAM...........: 0100..." (Linx). */
function lerRenavam(texto: string): string | null {
  return /RENAVAM[.\s]*:?\s*(\d{8,11})(?!\d)/i.exec(texto)?.[1] ?? null
}

export function classificarPdf(texto: string): TipoPdf | null {
  const t = texto.toUpperCase()
  if (t.includes('DANFE') && t.includes('CHAVE DE ACESSO')) return 'nota_fiscal'
  if (/PROPOSTA DE COMPRA DE VE[ÍI]CULO/.test(t)) return 'proposta'
  // A ATPV-e do Detran; o requerimento que a pede (mesma sigla) não conta.
  if (
    !/REQUERIMENTO DE PREENCHIMENTO/.test(t) &&
    (/ATPV/.test(t) || /AUTORIZA[ÇC][ÃA]O PARA TRANSFER[ÊE]NCIA/.test(t))
  )
    return 'atpv'
  return null
}

/** Extrai os dados de uma proposta do Bravos ou de um DANFE do Linx. */
export function lerPdf(textoOriginal: string): LeituraPdf {
  const texto = textoOriginal.replace(/\r/g, '')
  const maiusculo = texto.toUpperCase()
  const tipo = classificarPdf(texto)
  const leitura: LeituraPdf = {
    tipo,
    semTexto: texto.replace(/\s/g, '').length < 40,
    placas: [],
    chassi: null,
    numero: null,
    data: null,
    compradorNome: null,
    compradorDocumento: null,
    emitenteCnpj: null,
    emitenteNome: null,
    renavam: null,
    veiculo: null,
    endereco: null,
    bairro: null,
    cep: null,
    cidade: null,
    uf: null,
    loja: null
  }
  if (leitura.semTexto) return leitura

  const placaRotulada = /PLACA[.\s]*:\s*([A-Z]{3}\d[A-Z0-9]\d{2})(?![A-Z0-9])/.exec(maiusculo)?.[1]
  leitura.placas = placaRotulada ? [placaRotulada] : unicos(maiusculo.match(PLACA) ?? [])
  const chassiRotulado = /CHASSI[.\s]*:\s*([A-HJ-NPR-Z0-9]{17})(?![A-Z0-9])/.exec(maiusculo)?.[1]
  leitura.chassi = chassiRotulado ?? unicos(maiusculo.match(CHASSI) ?? [])[0] ?? null
  // "REPASSE 2.3" (proposta) ou "REPASSE\n4.2" (nota, quebrado em duas linhas).
  leitura.loja = /REPASSE\s+(\d\.\d)(?!\d)/.exec(maiusculo)?.[1] ?? null

  if (tipo === 'proposta') {
    // O número sai colado na data: "PROPOSTA 861609/11/2026 11:47:31EMISSÃO:".
    const m = /PROPOSTA\s+(\d+?)\s*(\d{2}\/\d{2}\/\d{4})/.exec(maiusculo)
    // Modelo da Eiffel: "PROPOSTA DE COMPRA DE VEÍCULO - NR. 008406".
    const nr = /PROPOSTA DE COMPRA DE VE[ÍI]CULO\s*-\s*NR\.?\s*(\d+)/.exec(maiusculo)?.[1]
    leitura.numero = m?.[1] ?? (nr ? String(Number(nr)) : null)
    leitura.data =
      dataIso(/EMISS[ÃA]O DA PROPOSTA:\s*(\d{2}\/\d{2}\/\d{4})/.exec(maiusculo)?.[1]) ??
      dataIso(m?.[2]) ??
      (nr ? dataIso(DATA.exec(texto)?.[0]) : null)
    leitura.compradorNome = limpo(/CLIENTE:\s*(.+?)\s+CNPJ\/CPF:/.exec(texto)?.[1])
    leitura.compradorDocumento = limpo(/CNPJ\/CPF:\s*([\d./-]{11,18})/.exec(texto)?.[1])
  } else if (tipo === 'atpv') {
    // Comprador: o primeiro CPF/CNPJ depois de ADQUIRENTE/COMPRADOR.
    const depois = maiusculo.split(/ADQUIRENTE|COMPRADOR/)[1] ?? ''
    leitura.compradorDocumento = limpo(
      /(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\d{3}\.?\d{3}\.?\d{3}-?\d{2})/.exec(depois)?.[1]
    )
    leitura.data = dataIso(DATA.exec(texto)?.[0])
    leitura.renavam = lerRenavam(texto)
  } else if (tipo === 'nota_fiscal') {
    const numero = /N[º°o]\.?\s*(\d{3}\.\d{3}\.\d{3})/i.exec(texto)?.[1]
    leitura.numero = numero ? String(Number(numero.replace(/\./g, ''))) : null
    leitura.data = dataIso(linhaApos(texto, /DATA DA EMISS[ÃA]O/i))
    const [antes, depois = ''] = texto.split(/DESTINAT[ÁA]RIO\s*\/\s*REMETENTE/i)
    leitura.emitenteCnpj = limpo(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/.exec(antes)?.[1])
    leitura.emitenteNome =
      limpo(/RECEBEMOS DE\s+([\s\S]+?)\s+OS PRODUTOS/i.exec(texto)?.[1])
        ?.toUpperCase()
        // "CARBURGO VEICULOS LTDA - CN", "... LTDA GRV": tira a sigla da filial.
        .replace(/\b(LTDA|EIRELI|S\/?A)\b.*$/, '$1')
        .replace(/\s+-\s+[A-Z ]{2,20}$/, '') ?? null
    leitura.compradorNome = linhaApos(depois, /NOME\s*\/?\s*RAZ[ÃA]O SOCIAL/i)
    leitura.compradorDocumento = linhaApos(depois, /CNPJ\s*\/\s*CPF/i)
    leitura.endereco = linhaApos(depois, /ENDERE[ÇC]O/i)
    leitura.bairro = linhaApos(depois, /BAIRRO\s*\/\s*DISTRITO/i)
    leitura.cep = linhaApos(depois, /CEP/)?.replace(/\D/g, '') || null
    leitura.cidade = linhaApos(depois, /MUNIC[ÍI]PIO/i)
    leitura.uf = /(?:^|\n)UF[ \t]*\n([A-Z]{2})(?:\n|$)/.exec(depois)?.[1] ?? null
    leitura.renavam = lerRenavam(texto)
    // "MARCA: X MODELO: Y" ou, no Linx, "MARCA.....: X DESCRICAO MODELO..: Y".
    const marca = limpo(/MARCA[.\s]*:\s*(.+?)\s+(?:DESCRICAO\s+)?MODELO[.\s]*:/.exec(texto)?.[1])
    const modelo = limpo(
      /MODELO[.\s]*:\s*(.+?)(?=\s+MOTOR\b|\s+RENAVAM\b|\s+CHASSI\b|\n|$)/.exec(texto)?.[1]
    )
    leitura.veiculo = modelo ?? marca
  }
  return leitura
}

// Pasta do carro ---------------------------------------------------------

/** Tira o que o Windows não aceita em nome de pasta ou arquivo. */
export function nomeSeguro(texto: string, limite = 60): string {
  const t = texto
    .replace(/[\\/:*?"<>|]/g, ' ')
    // \s cobre tab e quebra de linha; \p{Cc}, os demais caracteres de controle.
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limite)
    .replace(/[. ]+$/, '')
  return t || 'sem nome'
}

/** Caminho relativo à raiz do Repasse: "2026-11/2.4 Gravataí/ABC1D23 - JL Gomes". */
export function pastaDoCarro(dados: {
  /** Data da venda (ISO); o mês da venda decide a pasta. */
  vendidaEm: string
  lojaCodigo: string
  lojaNome: string
  placa: string
  lojista: string
}): string {
  const mes = dados.vendidaEm.slice(0, 7)
  return [
    mes,
    nomeSeguro(`${dados.lojaCodigo} ${dados.lojaNome}`),
    nomeSeguro(`${dados.placa.toUpperCase()} - ${dados.lojista}`, 70)
  ].join('/')
}

/** Nome padrão do arquivo dentro da pasta do carro. */
export function nomeArquivoPadrao(
  tipo: TipoDocumento,
  numero: string | null,
  extensao: string
): string {
  const ext = extensao.replace(/^\./, '').toLowerCase()
  return `${nomeSeguro([ROTULO_DOCUMENTO[tipo], numero].filter(Boolean).join(' '))}.${ext}`
}

/** Caminho relativo seguro: sem "..", sem unidade e sem barra inicial. */
export function caminhoRelativoValido(caminho: string): boolean {
  if (!caminho.trim() || caminho.length > 400) return false
  if (/^([\\/]|[A-Za-z]:)/.test(caminho)) return false
  return !caminho.split(/[\\/]/).some((p) => p === '..' || p === '.' || p === '')
}

// Etapas pós-nota --------------------------------------------------------

export type DocumentoVeiculo = 'digital' | 'dut_verde'

export type EtapaDocumento =
  | 'a_preparar'
  | 'requerimento_entregue'
  | 'procuracao_enviada'
  | 'atpv_emitida'
  | 'com_lojista'
  | 'assinada'
  | 'com_jorge'
  | 'devolvida'
  | 'acordo_com_lojista'
  | 'acordo_assinado'
  | 'cartorio'
  | 'aguardando'
  | 'finalizado'
  | 'entregue'

// Mantenha em sincronia com etapas_do_documento() no banco. Desde a 1.8.0:
// A preparar → Aguardando despachante/cartório → Finalizados → Entregue.
// O tipo do carro só muda os textos: digital vai ao despachante (ATPV-e),
// DUT físico vai ao cartório.
export const FLUXO: EtapaDocumento[] = ['a_preparar', 'aguardando', 'finalizado', 'entregue']
export const ETAPAS: Record<DocumentoVeiculo, EtapaDocumento[]> = {
  digital: FLUXO,
  dut_verde: FLUXO
}

export const ROTULO_DOCUMENTO_VEICULO: Record<DocumentoVeiculo, string> = {
  digital: 'Documento digital',
  dut_verde: 'DUT físico'
}

export type ComQuem = 'Repasse' | 'Despachante' | 'Lojista' | 'Diretoria' | 'Cartório' | 'Entregue'

interface InfoEtapa {
  rotulo: string
  comQuem: ComQuem
  /** Texto do botão que leva a esta etapa. */
  acao: string
}

export const INFO_ETAPA: Record<EtapaDocumento, InfoEtapa> = {
  a_preparar: { rotulo: 'A preparar', comQuem: 'Repasse', acao: 'Voltar para "A preparar"' },
  aguardando: {
    rotulo: 'Aguardando despachante/cartório',
    comQuem: 'Despachante',
    acao: 'Encaminhado'
  },
  finalizado: { rotulo: 'Finalizados', comQuem: 'Repasse', acao: 'Documento pronto' },
  entregue: { rotulo: 'Concluído', comQuem: 'Entregue', acao: 'Concluir' },
  // Etapas antigas (antes da 1.8.0): só aparecem no histórico.
  com_lojista: { rotulo: 'Com o lojista', comQuem: 'Lojista', acao: 'Enviado ao lojista' },
  assinada: { rotulo: 'Assinado', comQuem: 'Repasse', acao: 'Voltou assinado' },
  com_jorge: {
    rotulo: 'Diretoria/cartório',
    comQuem: 'Diretoria',
    acao: 'Enviar à diretoria/cartório'
  },
  requerimento_entregue: {
    rotulo: 'Requerimento com o despachante',
    comQuem: 'Despachante',
    acao: 'Requerimento entregue'
  },
  procuracao_enviada: {
    rotulo: 'Procuração enviada',
    comQuem: 'Despachante',
    acao: 'Procuração enviada'
  },
  atpv_emitida: { rotulo: 'ATPV emitida', comQuem: 'Repasse', acao: 'ATPV chegou' },
  devolvida: { rotulo: 'Devolver ao lojista', comQuem: 'Repasse', acao: 'Diretoria assinou' },
  acordo_com_lojista: {
    rotulo: 'Acordo com o lojista',
    comQuem: 'Lojista',
    acao: 'Acordo enviado'
  },
  acordo_assinado: {
    rotulo: 'Acordo assinado',
    comQuem: 'Repasse',
    acao: 'Acordo voltou assinado'
  },
  cartorio: { rotulo: 'No cartório', comQuem: 'Cartório', acao: 'Foi para o cartório' }
}

/** Com quem o processo está, considerando o tipo do carro. */
export function comQuem(etapa: EtapaDocumento, tipo: DocumentoVeiculo | null): ComQuem {
  if (etapa === 'aguardando') return tipo === 'dut_verde' ? 'Cartório' : 'Despachante'
  return INFO_ETAPA[etapa].comQuem
}

/** Rótulo da etapa considerando o tipo ("Aguardando despachante", "Aguardando cartório"). */
export function rotuloEtapa(etapa: EtapaDocumento, tipo: DocumentoVeiculo | null): string {
  if (etapa === 'aguardando' && tipo)
    return tipo === 'dut_verde' ? 'Aguardando cartório' : 'Aguardando despachante'
  return INFO_ETAPA[etapa].rotulo
}

/**
 * Texto do botão que leva o processo para `para`. Sem tipo definido, devolve
 * null para "aguardando" e "finalizado": a tela pergunta o caminho.
 */
export function acaoPara(para: EtapaDocumento, tipo: DocumentoVeiculo | null): string | null {
  if (para === 'aguardando') {
    if (!tipo) return null
    return tipo === 'digital' ? 'Encaminhado ao despachante' : 'Acordo encaminhado ao cartório'
  }
  if (para === 'finalizado') {
    if (!tipo) return null
    return tipo === 'digital' ? 'ATPV-e emitida' : 'DUT físico pronto'
  }
  return INFO_ETAPA[para].acao
}

/** Dias que um processo pode ficar em cada etapa antes de atrasar. */
export function prazoDaEtapa(etapa: EtapaDocumento): number {
  if (etapa === 'aguardando') return 10
  return INFO_ETAPA[etapa].comQuem === 'Lojista' ? 6 : 3
}

export type CorPrazo = 'vermelho' | 'amarelo' | 'verde'

/** Vermelho: atrasado. Amarelo: vence em até 1 dia. Verde: no prazo. */
export function corDoPrazo(etapa: EtapaDocumento, diasNaEtapa: number): CorPrazo {
  const restam = prazoDaEtapa(etapa) - diasNaEtapa
  if (restam <= 0) return 'vermelho'
  if (restam <= 1) return 'amarelo'
  return 'verde'
}

/** Próxima etapa do processo, ou null se já terminou. */
export function proximaEtapa(
  tipo: DocumentoVeiculo | null,
  etapa: EtapaDocumento | null
): EtapaDocumento | null {
  void tipo
  if (!etapa) return null
  const i = FLUXO.indexOf(etapa)
  return i >= 0 && i < FLUXO.length - 1 ? FLUXO[i + 1] : null
}

export function etapaAnterior(
  tipo: DocumentoVeiculo | null,
  etapa: EtapaDocumento | null
): EtapaDocumento | null {
  void tipo
  if (!etapa) return null
  const i = FLUXO.indexOf(etapa)
  return i > 0 ? FLUXO[i - 1] : null
}

// Modelos (acordo e requerimento) ---------------------------------------

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro'
]

/** "2026-08-04" → "04 de AGOSTO, 2026" (como nos acordos atuais). */
export function dataPorExtenso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return iso
  return `${m[3]} de ${MESES[Number(m[2]) - 1].toUpperCase()}, ${m[1]}`
}

/** Marcadores {{campo}} usados num texto de modelo. */
export function marcadoresDoModelo(texto: string): string[] {
  return unicos([...texto.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]))
}

/** Troca {{campo}} pelo valor. Campo sem valor vira "________" para ficar visível. */
export function preencherModelo(
  texto: string,
  campos: Record<string, string | null | undefined>,
  opcionais: ReadonlySet<string> = CAMPOS_OPCIONAIS
): string {
  return texto.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, campo: string) => {
    const valor = campos[campo]?.trim()
    return valor ? valor : opcionais.has(campo) ? '' : '________'
  })
}

/** Campos que podem ficar em branco sem aviso (nem todo lojista tem). */
export const CAMPOS_OPCIONAIS: ReadonlySet<string> = new Set([
  'complemento',
  'procuradores',
  'lojista_email'
])

/** Campos obrigatórios do modelo que ficaram sem valor. */
export function camposFaltando(
  texto: string,
  campos: Record<string, string | null | undefined>,
  opcionais: ReadonlySet<string> = CAMPOS_OPCIONAIS
): string[] {
  return marcadoresDoModelo(texto).filter((c) => !opcionais.has(c) && !campos[c]?.trim())
}

// Pastas que já existem na rede ------------------------------------------

function semAcento(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
}

const PALAVRAS_COMUNS = new Set([
  'LTDA',
  'ME',
  'EPP',
  'EIRELI',
  'SA',
  'S',
  'A',
  'DE',
  'DA',
  'DO',
  'DOS',
  'DAS',
  'E',
  'COMERCIO',
  'VEICULOS',
  'AUTOMOVEIS',
  'MULTIMARCAS',
  'MOTORS',
  'AUTO'
])

function palavras(nome: string): string[] {
  return semAcento(nome)
    .split(/[^A-Z0-9]+/)
    .filter(Boolean)
}

/**
 * Pastas de "documentos lojistas" mais parecidas com o nome do lojista,
 * da melhor para a pior. Palavras comuns ("VEICULOS", "LTDA") pesam pouco.
 */
export function sugerirPastasLojista(
  nomes: (string | null | undefined)[],
  pastas: string[],
  limite = 5
): string[] {
  const alvos = nomes.filter((n): n is string => !!n?.trim()).map(palavras)
  const pontuar = (pasta: string): number => {
    const p = palavras(pasta)
    let melhor = 0
    for (const alvo of alvos) {
      let pontos = 0
      for (const palavra of new Set(alvo)) {
        if (p.includes(palavra)) pontos += PALAVRAS_COMUNS.has(palavra) ? 0.2 : 1
      }
      const raras = new Set(alvo.filter((x) => !PALAVRAS_COMUNS.has(x))).size || 1
      // Igual ao nome inteiro vale mais do que só bater palavras.
      if (semAcento(pasta).trim() === alvo.join(' ')) pontos += 2
      melhor = Math.max(melhor, pontos / raras)
    }
    return melhor
  }
  return pastas
    .map((pasta) => ({ pasta, pontos: pontuar(pasta) }))
    .filter((x) => x.pontos >= 0.5)
    .sort((a, b) => b.pontos - a.pontos || a.pasta.localeCompare(b.pasta))
    .slice(0, limite)
    .map((x) => x.pasta)
}

/**
 * A placa nos dois formatos: Mercosul (ABC1D23) e antigo (ABC1323). O 5º
 * caractere troca letra por número (A=0 ... J=9). Pastas antigas usam o outro.
 */
export function variantesPlaca(placa: string): string[] {
  const p = placa.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(p)) return []
  const quinto = p[4]
  const outro = /\d/.test(quinto)
    ? String.fromCharCode(65 + Number(quinto))
    : quinto <= 'J'
      ? String(quinto.charCodeAt(0) - 65)
      : null
  return outro ? [p, p.slice(0, 4) + outro + p.slice(5)] : [p]
}

/** Mesma placa, num formato ou no outro? */
export function mesmaPlaca(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  const va = variantesPlaca(a)
  return variantesPlaca(b).some((x) => va.includes(x))
}

/**
 * O nome (arquivo ou pasta) cita essa placa? Aceita "ABC-1D23", "abc1d23",
 * "ABC 1D23" e a mesma placa no formato antigo (ABC1323).
 */
export function nomeCitaPlaca(nome: string, placa: string): boolean {
  const alvos = variantesPlaca(placa)
  if (alvos.length === 0) return false
  return semAcento(nome)
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/([A-Z]{3}) (\d[A-Z0-9]\d{2})(?![A-Z0-9])/g, '$1$2')
    .split(' ')
    .some((p) => alvos.includes(p))
}

/** O nome cita esse chassi (inteiro, ou os 8 últimos caracteres)? */
export function nomeCitaChassi(nome: string, chassi: string | null | undefined): boolean {
  const c = (chassi ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (c.length !== 17) return false
  const palavrasDoNome = semAcento(nome).split(/[^A-Z0-9]+/)
  return palavrasDoNome.includes(c) || palavrasDoNome.includes(c.slice(-8))
}

// Contrato com o processo principal --------------------------------------

/** Um PDF esperando na _Entrada ou no _Revisar. */
export interface ArquivoLido {
  arquivo: string
  origem: 'entrada' | 'revisar'
  leitura: LeituraPdf
  /** Só no _Revisar: por que o arquivo não foi arquivado sozinho. */
  motivo: string | null
}

export type BasePasta = 'repasse' | 'lojistas' | 'procuracoes'

export interface StatusDocumentos {
  repasse: string
  lojistas: string
  procuracoes: string
  /** A pasta do Repasse existe e está acessível neste PC. */
  acessivel: boolean
  observando: boolean
}

export interface ArquivoDaPasta {
  nome: string
  modificadoEm: string
}

export interface PastaLojista {
  /** Pastas parecidas com o nome do lojista, da melhor para a pior. */
  sugestoes: string[]
  /** Arquivos da pasta escolhida (vazio se nenhuma foi escolhida). */
  arquivos: ArquivoDaPasta[]
  /** Arquivo com "contrato" no nome, se houver. */
  contratoSocial: string | null
}

/** Arquivo lido da rede para subir ao bucket e enviar pelo WhatsApp. */
export interface ArquivoParaEnvio {
  nome: string
  mime: string
  base64: string
}

const MIME_ENVIO: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png'
}

/** Tipo do arquivo se ele pode ser enviado pelo WhatsApp (PDF ou imagem); null se não. */
export function mimeParaEnvio(nome: string): string | null {
  return MIME_ENVIO[nome.slice(nome.lastIndexOf('.') + 1).toLowerCase()] ?? null
}

/** O nome do arquivo indica uma procuração (e não autorização, ATPV, requerimento...). */
export function ehProcuracao(nome: string): boolean {
  const n = nome.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
  if (/AUTORIZA|ATPV|REQUERIMENTO|CRLV|CRV|NOTA|PROPOSTA|COMPROVANTE|RELATORIO|VALIDAR/.test(n))
    return false
  return /PROCURA|\bPROC\b/.test(n)
}

/**
 * O nome indica a AFU, a autorização que o cliente assina no carro digital
 * ("AUTORIZACAO_HB20_RAISSA_assinado.pdf"). Os relatórios de validação da
 * assinatura ("Relatorio - ...", "Validar ITI ...") ficam de fora.
 */
export function ehAutorizacao(nome: string): boolean {
  const n = nome.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
  if (/RELATORIO|VALIDAR|ATPV|REQUERIMENTO/.test(n)) return false
  return /AUTORIZA|\bAFU\b/.test(n)
}

/** Quem passou a procuração (o proprietário anterior): nome e CPF/CNPJ. */
export interface DadosProcuracao {
  nome: string | null
  documento: string | null
}

/** Quem passou a procuração: nome e CPF/CNPJ. Null se o texto não é de procuração. */
export function lerProcuracao(texto: string): DadosProcuracao | null {
  const d = lerDocumentoCliente(texto)
  return d?.tipo === 'procuracao' ? { nome: d.nome, documento: d.documento } : null
}

/** Tudo o que dá para tirar da procuração ou da AFU do cliente. */
export interface DocumentoCliente extends DadosProcuracao {
  tipo: 'procuracao' | 'autorizacao' | 'crlv' | 'nota_fiscal'
  placa: string | null
  chassi: string | null
  renavam: string | null
  /** Quem recebe a procuração (na AFU, quem é autorizado): a empresa que vendeu. */
  procuradora: Procuradora | null
}

/** Empresa que recebe a procuração e a cidade onde o documento foi assinado. */
export interface Procuradora {
  nome: string
  cnpj: string | null
  cidade: string | null
}

const MINUSCULAS_CIDADE = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E'])

/** "GRAVATAÍ, 18 de novembro de 2026" → "Gravataí". Null se não achar. */
function cidadeDaAssinatura(t: string): string | null {
  const m = /((?:\p{L}+ ){0,3}\p{L}+)\s*,?\s+\d{1,2}\s+de\s+\p{L}+\s+de\s+\d{4}/u.exec(t)
  if (!m) return null
  const palavrasCidade = m[1].split(' ')
  // Descarta o fim da frase anterior ("atos já praticados CAXIAS DO SUL").
  while (palavrasCidade.length && /^\p{Ll}/u.test(palavrasCidade[0])) palavrasCidade.shift()
  if (palavrasCidade.length === 0) return null
  return palavrasCidade
    .map((p, i) =>
      i > 0 && MINUSCULAS_CIDADE.has(p.toUpperCase())
        ? p.toLowerCase()
        : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()
    )
    .join(' ')
}

/** CPF/CNPJ logo depois do rótulo ("CPF nº", "CNPJ sob nº", "CNPJ/CPF:"). Decide pelos dígitos. */
function documentoRotulado(trecho: string): string | null {
  const re = /\b(?:CPF|CNPJ)\b/gi
  for (let m = re.exec(trecho); m; m = re.exec(trecho)) {
    const depois = trecho.slice(m.index + m[0].length, m.index + m[0].length + 45)
    const achado = /^[^\d]{0,20}?([\d][\d.\-/ ]{9,22}\d)/.exec(depois)?.[1]
    if (!achado) continue
    const d = achado.replace(/\D/g, '')
    if (d.length === 11 || d.length === 14) return formatarCpfCnpj(d)
  }
  return null
}

/** Nome em maiúsculas até onde começam a qualificação ou os documentos. */
function cortarNome(trecho: string): string | null {
  const nome = trecho
    .split(
      /\s*,|\s+\(A\)|\s+NACIONALIDADE\b|\s+PORTADOR|\s+CADASTRA|\s+INSCRIT|\s+CPF\b|\s+CNPJ\b|\s+RG\b|\s+BRASILEIR|\s+ABAIXO\b|\s+\d/i
    )[0]
    ?.replace(/\s+/g, ' ')
    .replace(/[^\p{L})]+$/u, '')
    .trim()
    .toUpperCase()
  return nome && nome.length >= 3 && nome.length <= 120 ? nome : null
}

/**
 * Lê a procuração (PF ou PJ, nos vários modelos das lojas) ou a AFU do
 * cliente: quem assina, CPF/CNPJ, placa, chassi, renavam e a empresa que
 * recebe a procuração. Null se o texto não é nenhum dos dois.
 */
export function lerDocumentoCliente(texto: string): DocumentoCliente | null {
  const t = texto.replace(/\s+/g, ' ')
  const T = t.toUpperCase()
  // A nota fiscal do repasse traz chassi e renavam do carro.
  if (classificarPdf(texto) === 'nota_fiscal') {
    const nota = lerPdf(texto)
    return {
      tipo: 'nota_fiscal',
      nome: null,
      documento: null,
      placa: nota.placas[0] ?? null,
      chassi: nota.chassi,
      renavam: nota.renavam,
      // Quem emitiu a nota é quem vendeu: é a empresa procuradora do acordo.
      procuradora: nota.emitenteCnpj
        ? { nome: nota.emitenteNome ?? '', cnpj: nota.emitenteCnpj, cidade: null }
        : null
    }
  }
  if (/CERTIFICADO DE REGISTRO E LICENCIAMENTO/.test(T)) return lerCrlv(T)
  const procuracao =
    /INSTRUMENTO PARTICULAR DE (?:MANDATO|PROCURA[ÇC][ÃA]O)\s*,?\s*/i.exec(t) ??
    /\bOUTORGANTE\s*:\s*/i.exec(t)
  const afu = procuracao ? null : /\bEU\s*,\s*/i.exec(t)
  if (!procuracao && !(afu && /AUTORIZ/i.test(t) && /DE MINHA PROPRIEDADE/i.test(t))) return null

  let nome: string | null
  let documento: string | null
  let procuradora: DocumentoCliente['procuradora'] = null
  if (procuracao) {
    const resto = t.slice(procuracao.index + procuracao[0].length)
    const outorgante = resto.split(/NOMEIO|CONSTITUO|OUTORGADO/i)[0]
    nome = cortarNome(outorgante)
    documento = documentoRotulado(outorgante)
    // "nomeio e constituo EMPRESA LTDA ou FULANO ..., CNPJ 91.667.618/0001-65"
    const constituo = /CONSTITUO\s*/i.exec(resto)
    const outorgado = constituo
      ? resto.slice(constituo.index + constituo[0].length).slice(0, 400)
      : ''
    const empresa = /^\s*(.+?(?:LTDA|S\.?\s?A\.?|EIRELI|ME)\b\.?)/i.exec(outorgado)?.[1]
    if (empresa && !/\bOU\b/i.test(empresa)) {
      const cnpj = /(\d{2}\.?\d{3}\.?\d{3}\s*\/?\s*\d{4}\s*-?\s*\d{2})/.exec(outorgado)?.[1]
      const d = cnpj?.replace(/\D/g, '')
      procuradora = {
        nome: empresa.replace(/\s+/g, ' ').trim().toUpperCase(),
        cnpj: d && d.length === 14 ? formatarCpfCnpj(d) : null,
        cidade: cidadeDaAssinatura(t)
      }
    }
  } else {
    // AFU: "Eu, FULANO , abaixo assinado, portador(a) do CPF 000... , declaro"
    const resto = t.slice(afu!.index + afu![0].length)
    const trecho = resto.split(/DECLARO/i)[0]
    nome = cortarNome(trecho)
    documento = documentoRotulado(trecho)
    const autorizada = /AUTORIZO\s+(?:A|O)\s+(.+?(?:LTDA|S\.?\s?A\.?|EIRELI)\b\.?)/i.exec(t)?.[1]
    if (autorizada)
      procuradora = {
        nome: autorizada.replace(/\s+/g, ' ').trim().toUpperCase(),
        cnpj: null,
        cidade: cidadeDaAssinatura(t)
      }
  }

  const placaRotulada = /PLACA\s*:?\s*([A-Z]{3}-?\d[A-Z0-9]\d{2})(?![A-Z0-9])/.exec(T)?.[1]
  const placa = (placaRotulada ?? T.match(PLACA)?.[0] ?? null)?.replace('-', '') ?? null
  const chassi =
    /CHASSI\s*:?\s*([A-HJ-NPR-Z0-9]{17})(?![A-Z0-9])/.exec(T)?.[1] ?? T.match(CHASSI)?.[0] ?? null
  return {
    tipo: procuracao ? 'procuracao' : 'autorizacao',
    nome,
    documento,
    placa,
    chassi,
    renavam: lerRenavam(t),
    procuradora
  }
}

/**
 * CRLV-e: os valores vêm depois dos rótulos, na ordem renavam, placa...; o
 * dono aparece com o CPF/CNPJ logo depois do nome.
 */
function lerCrlv(T: string): DocumentoCliente {
  const m = /(?<!\d)(\d{9,11})\s+([A-Z]{3}\d[A-Z0-9]\d{2})(?![A-Z0-9])/.exec(T)
  const dono =
    /APLICAVEL\s+([A-ZÀ-Ú][A-ZÀ-Ú .'-]{3,100}?)\s+(\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/.exec(
      T
    )
  return {
    tipo: 'crlv',
    nome: dono?.[1]?.trim() ?? null,
    documento: dono?.[2] ?? null,
    placa: m?.[2] ?? null,
    chassi: T.match(CHASSI)?.[0] ?? null,
    renavam: m?.[1] ?? null,
    procuradora: null
  }
}

/** O que se juntou da procuração, AFU e CRLV do carro (de um ou mais arquivos). */
export interface DadosCliente {
  nome: string | null
  documento: string | null
  chassi: string | null
  renavam: string | null
  procuradora: Procuradora | null
  /** Arquivo de onde vieram nome e CPF/CNPJ (ou o primeiro lido). */
  arquivo: string
  /** Todos os arquivos que contribuíram. */
  fontes: string[]
}

/**
 * Junta o que foi lido de vários arquivos do cliente. Ignora o que é de outro
 * carro (placa ou chassi diferentes). Para quem assina, vale a procuração,
 * depois a AFU, depois o CRLV.
 */
export function juntarDocumentosCliente(
  lidos: { arquivo: string; doc: DocumentoCliente }[],
  carro: { placa: string; chassi?: string | null }
): DadosCliente | null {
  const chassi = carro.chassi?.toUpperCase() || null
  const doCarro = lidos.filter(({ doc }) => {
    if (chassi && doc.chassi) return doc.chassi === chassi
    if (doc.placa) return mesmaPlaca(doc.placa, carro.placa)
    return true // sem placa nem chassi legíveis: estava na pasta da placa
  })
  if (doCarro.length === 0) return null
  const peso = { procuracao: 0, autorizacao: 1, crlv: 2, nota_fiscal: 3 } as const
  const ordem = [...doCarro].sort((a, b) => peso[a.doc.tipo] - peso[b.doc.tipo])
  const quem =
    ordem.find(({ doc }) => doc.nome && doc.documento) ?? ordem.find(({ doc }) => doc.nome)
  const primeiro = <K extends 'chassi' | 'renavam' | 'procuradora'>(
    k: K
  ): DocumentoCliente[K] | null => ordem.find(({ doc }) => doc[k])?.doc[k] ?? null
  // Empresa procuradora: a emitente da nota (a filial que vendeu); senão a da
  // procuração (com CNPJ); senão só o nome, da AFU.
  const procuradora =
    doCarro.find(({ doc }) => doc.tipo === 'nota_fiscal' && doc.procuradora)?.doc.procuradora ??
    ordem.find(({ doc }) => doc.procuradora?.cnpj)?.doc.procuradora ??
    primeiro('procuradora')
  const dados: DadosCliente = {
    nome: quem?.doc.nome ?? null,
    documento: quem?.doc.documento ?? null,
    chassi: primeiro('chassi'),
    renavam: primeiro('renavam'),
    procuradora,
    arquivo: (quem ?? ordem[0]).arquivo,
    fontes: [
      ...new Set(
        ordem.filter(({ doc }) => doc.nome || doc.chassi || doc.renavam).map((x) => x.arquivo)
      )
    ]
  }
  return dados.nome || dados.documento || dados.chassi || dados.renavam || dados.procuradora
    ? dados
    : null
}

function formatarCpfCnpj(doc: string): string {
  const d = doc.replace(/\D/g, '')
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return doc
}

/** Texto comum dentro do RTF: escapa \ { } e acentos (\uN?). */
function textoRtf(v: string): string {
  let r = ''
  for (const ch of v) {
    const c = ch.codePointAt(0)!
    if (ch === '\\' || ch === '{' || ch === '}') r += '\\' + ch
    else if (c > 126) r += `\\u${c > 32767 ? c - 65536 : c}?`
    else r += ch
  }
  return r
}

/**
 * Preenche o modelo RTF (o arquivo original do repasse com [[campo]] nos
 * lugares dos dados): formatação idêntica, só os dados mudam.
 */
export function preencherRtf(modelo: string, valores: Record<string, string>): string {
  return modelo.replace(/\[\[([a-z_]+)\]\]/g, (_, campo: string) =>
    textoRtf((valores[campo] ?? '').trim())
  )
}
