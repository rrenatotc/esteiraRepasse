// Texto do carro vindo da avaliação de origem e a sombra dos cartões grandes.
import type { Linkagem } from '@shared/linkagem'

export function descricaoVeiculo(l: Linkagem): string {
  return l.origem?.veiculo ?? l.origem?.modelo ?? 'Veículo'
}

export function detalhesVeiculo(l: Linkagem): string[] {
  const o = l.origem
  if (!o) return []
  const ano = o.ano_fabricacao && o.ano_modelo ? `${o.ano_fabricacao}/${o.ano_modelo}` : null
  const km =
    o.kilometragem != null ? `${new Intl.NumberFormat('pt-BR').format(o.kilometragem)} km` : null
  return [o.marca, ano, km, o.cor].filter((x): x is string => !!x)
}

export const SOMBRA_CARTAO =
  'shadow-[0_1px_2px_rgba(0,30,80,0.04),0_12px_40px_-20px_rgba(0,30,80,0.18)]'
