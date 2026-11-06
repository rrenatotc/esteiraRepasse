export interface Item {
  code: string
  name: string
}
export interface Candidato {
  modelId: number
  yearId: string
  nome: string
  s: number
}
export type Resolucao =
  | { brandId: number; escolhido: Candidato | null; candidatos: Candidato[]; confianca: 'alta' | 'media' | 'baixa'; reason?: string }
  | { reason: string }

export function resolve(
  veiculo: { modelo: string; marca: string | null; anoMod: number | string },
  fontes: {
    brandList: Item[]
    modelsOf: (marca: number) => Promise<Item[] | null>
    yearsOf: (marca: number, modelo: number) => Promise<Item[] | null>
  }
): Promise<Resolucao>
