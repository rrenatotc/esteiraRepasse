// Linkagem (aba da Esteira): tipos e regras puras, espelhando a migration
// 20261212200000_linkagem.sql. Valores em reais (number), como o banco guarda
// em linkagens.valor_* (numeric(12,2)).
import { normalizarPlaca, placaValida } from './placa'

export type StatusLinkagem =
  'consultando' | 'aguardando_aprovacao' | 'aprovada' | 'gravando' | 'linkada' | 'recusada' | 'erro'

/**
 * Snapshot da avaliação de origem gravado pela ponte em linkagens.origem.
 * Chaves = colunas de CNP.VEI_AVALIACAO em minúsculas. Tudo opcional.
 */
export interface OrigemAvaliacao {
  veiculo?: string | null
  modelo?: string | null
  versao?: string | null
  marca?: string | null
  ano_fabricacao?: number | null
  ano_modelo?: number | null
  kilometragem?: number | null
  cor?: string | null
  combustivel?: string | null
  cliente_origem?: number | null
  val_mercado?: number | null
  dta_avaliacao?: string | null
}

export interface LojaLinkagem {
  id: number
  codigo: string
  nome: string
}

export interface Linkagem {
  id: number
  solicitante: string
  solicitante_nome: string | null
  cliente: number
  placa: string
  loja: LojaLinkagem
  empresa: number
  revenda: number
  status: StatusLinkagem
  origem_empresa: number | null
  origem_avaliacao: number | null
  origem: OrigemAvaliacao | null
  valor_avaliado: number | null
  validade_origem: string | null
  avisos: string[]
  valor_aprovado: number | null
  aprovado_em: string | null
  motivo: string | null
  avaliacao_bravos: number | null
  tentativas: number
  gravado_em: string | null
  created_at: string
  updated_at: string
}

export interface StatusPonte {
  visto_em: string | null
  oracle_ok: boolean | null
  mensagem: string | null
}

/** Consulta da placa feita pelo próprio app, direto no Oracle (main/bravos). */
export interface PedidoConsultaBravos {
  cliente: number
  placa: string
  empresa: number
}

export type ResultadoConsultaBravos =
  | {
      ok: true
      origem: Record<string, unknown>
      origemEmpresa: number
      origemAvaliacao: number
      valor: number
      validade: string
      avisos: string[]
      jaLinkada: number | null
    }
  /** falhaConexao: o Bravos não respondeu; o pedido fica em "consultando". */
  | { ok: false; motivo: string; falhaConexao?: boolean }

export interface StatusBravos {
  /** Senha do Oracle guardada neste PC. */
  configurado: boolean
  /** Último erro de conexão, ou null se a última tentativa deu certo. */
  erro: string | null
}

export const ROTULO_STATUS_LINKAGEM: Record<StatusLinkagem, string> = {
  consultando: 'Consultando Bravos',
  aguardando_aprovacao: 'Aguardando aprovação',
  aprovada: 'Aprovada',
  gravando: 'Gravando no Bravos',
  linkada: 'Linkada',
  recusada: 'Recusada',
  erro: 'Com erro'
}

/** Validade da avaliação de origem vencida (ISO yyyy-mm-dd, comparada com hoje local). */
export function avaliacaoVencida(validade: string | null, hoje = new Date()): boolean {
  if (!validade) return false
  const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
  return validade.slice(0, 10) < hojeIso
}

/** A ponte está viva se bateu há menos de 60 s e o Oracle respondeu. */
export function ponteOnline(p: StatusPonte | null | undefined, agora = Date.now()): boolean {
  if (!p?.visto_em) return false
  return agora - new Date(p.visto_em).getTime() < 60_000 && p.oracle_ok === true
}

/** Só lojas com código empresa.revenda (o banco recusa as outras). */
export function lojaLinkavel(codigo: string): boolean {
  return /^\d+\.\d+$/.test(codigo)
}

// ---------- Placa ----------

/** Digitação: normaliza e corta em 7 caracteres. */
export function placaDigitada(texto: string): string {
  return normalizarPlaca(texto).slice(0, 7)
}

/** Exibição: ABC-1D23. Funciona com a placa incompleta. */
export function mascararPlaca(texto: string): string {
  const p = placaDigitada(texto)
  return p.length > 3 ? `${p.slice(0, 3)}-${p.slice(3)}` : p
}

/** Motivo para mostrar ao vendedor, ou null se a placa estiver ok. */
export function problemaNaPlaca(texto: string): string | null {
  const p = placaDigitada(texto)
  if (p.length < 7) return 'A placa tem 7 caracteres.'
  if (!/^[A-Z]{3}/.test(p)) return 'A placa começa com 3 letras.'
  if (!/^[A-Z]{3}[0-9]/.test(p)) return 'O 4º caractere é um número.'
  if (!placaValida(p)) return 'Os dois últimos caracteres são números.'
  return null
}

// ---------- Valores em reais ----------

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const SEM_SIMBOLO = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

/** R$ 98.000,00; "—" quando não há valor. */
export function formatarReais(valor: number | null | undefined): string {
  return valor == null || !Number.isFinite(valor) ? '—' : BRL.format(valor).replace(/\u00a0/g, ' ')
}

export function formatarNumeroReais(valor: number): string {
  return SEM_SIMBOLO.format(valor)
}

/**
 * Lê "R$ 98.000,50", "98000", "98.000" ou "1.234,5". Ponto é milhar e vírgula
 * decimal; um ponto seguido de 1 ou 2 dígitos no fim vale como decimal.
 */
export function lerReais(texto: string): number | null {
  let t = texto.replace(/R\$|\s/g, '')
  if (!t || /[^0-9.,]/.test(t)) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, '')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

/** Máscara de centavos: só dígitos, os 2 últimos são centavos. */
export function valorDeDigitos(texto: string): number {
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11)
  return digitos ? Number(digitos) / 100 : 0
}

/** Diferença percentual de `novo` sobre `base` (positivo = acima). */
export function diferencaPercentual(base: number, novo: number): number {
  return base > 0 ? ((novo - base) / base) * 100 : 0
}

/** numeric pode chegar como string pelo PostgREST. */
export function numeroOuNulo(v: number | string | null | undefined): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

// ---------- Erros ----------

export const AVALIACAO_VENCIDA = 'AVALIACAO_VENCIDA'

export class ErroLinkagem extends Error {
  constructor(
    mensagem: string,
    readonly codigo?: string
  ) {
    super(mensagem)
    this.name = 'ErroLinkagem'
  }
}

/** Mensagem pronta para a tela. As RPCs já devolvem texto em português. */
export function traduzirErroLinkagem(erro: unknown): ErroLinkagem {
  if (erro instanceof ErroLinkagem) return erro
  const e = (typeof erro === 'object' && erro !== null ? erro : {}) as {
    code?: string
    message?: string
  }
  const msg = e.message ?? (typeof erro === 'string' ? erro : '')

  if (msg.includes(AVALIACAO_VENCIDA))
    return new ErroLinkagem(
      'A avaliação de origem venceu. Confirme o valor para gravar com nova validade.',
      AVALIACAO_VENCIDA
    )
  if (/Failed to fetch|NetworkError|fetch failed|ERR_INTERNET|Load failed/i.test(msg))
    return new ErroLinkagem(
      'Sem conexão com o servidor. Verifique a internet e tente de novo.',
      'rede'
    )
  if (/jwt expired|refresh token/i.test(msg))
    return new ErroLinkagem('Sua sessão expirou. Entre de novo.', 'sessao')

  switch (e.code) {
    case '23505':
      return new ErroLinkagem(msg || 'Já existe um pedido igual em andamento.', e.code)
    case '22023':
      return new ErroLinkagem(msg || 'Algum dado está inválido. Confira e tente de novo.', e.code)
    case '42501':
      return new ErroLinkagem(
        msg && !/permission denied|row-level security/i.test(msg)
          ? msg
          : 'Você não tem permissão para fazer isso.',
        e.code
      )
    case '55000':
    case 'P0002':
      return new ErroLinkagem(msg || 'Este pedido mudou de situação. Atualize a tela.', e.code)
    case 'PGRST301':
    case 'PGRST303':
      return new ErroLinkagem('Sua sessão expirou. Entre de novo.', 'sessao')
  }
  return new ErroLinkagem('Algo deu errado. Tente de novo em instantes.', e.code)
}
