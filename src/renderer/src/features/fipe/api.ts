import type { VeiculoFipe } from '@shared/fipe'
import type { Tabela } from '@shared/tipos'

/** Descrição do veículo para o casamento com a FIPE: o texto original do Bravos, se houver. */
export function veiculoParaFipe(
  v: Pick<Tabela<'veiculos'>, 'marca' | 'modelo' | 'ano_modelo'> & {
    dados_bravos?: Tabela<'veiculos'>['dados_bravos']
  },
  referencia?: number
): VeiculoFipe {
  const bravos = v.dados_bravos as Record<string, unknown> | null | undefined
  const original = typeof bravos?.['Modelo'] === 'string' ? (bravos['Modelo'] as string).trim() : ''
  return {
    descricao: original || `${v.marca}/${v.modelo}`,
    marca: v.marca,
    anoModelo: v.ano_modelo,
    referencia
  }
}

export const reaisFipe = (valor: number): string =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** "novembro/2026" → "Novembro/2026" */
export const nomeMesFipe = (mes: string): string => mes.charAt(0).toUpperCase() + mes.slice(1)
