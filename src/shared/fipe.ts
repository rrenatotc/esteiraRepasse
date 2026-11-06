// Tipos da consulta FIPE (main ↔ renderer).

export interface MesFipe {
  /** Código da tabela de referência da FIPE. */
  codigo: number
  /** "novembro/2026" */
  mes: string
}

export interface OpcaoFipe {
  codigo: string
  nome: string
}

export interface PrecoFipe {
  referencia: number
  mes: string
  valor: number
  codigoFipe: string
  marca: string
  modelo: string
  combustivel: string
  anoModelo: number
}

export interface VeiculoFipe {
  /** Texto do Bravos ("VW/POLO HL AB") ou "marca/modelo" do cadastro. */
  descricao: string
  marca: string | null
  anoModelo: number | null
  /** Mês de referência; sem ele, o mais recente. */
  referencia?: number
}

export interface CandidatoFipe {
  marca: number
  modelo: number
  ano: string
  nome: string
}

export type ResultadoFipeVeiculo =
  | {
      ok: true
      confianca: 'alta' | 'media' | 'baixa'
      referencia: number
      atual: PrecoFipe
      anterior: PrecoFipe | null
      candidatos: CandidatoFipe[]
    }
  | { ok: false; motivo: string; referencia: number; candidatos: CandidatoFipe[] }

/** Variação percentual do mês anterior para o atual. */
export function variacaoFipe(atual: number, anterior: number | null | undefined): number | null {
  if (!anterior) return null
  return ((atual - anterior) / anterior) * 100
}
