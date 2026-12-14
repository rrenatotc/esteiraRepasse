import { formatarReais, type Linkagem } from '@shared/linkagem'
import { Placa } from '@renderer/components/Placa'
import { Girando } from '@renderer/components/ui/button'
import { StatusPill, Vazio } from './componentes'
import { descricaoVeiculo } from './veiculo'

export function MinhasLinkagens(p: {
  itens: Linkagem[]
  carregando: boolean
  aoAbrir: (l: Linkagem) => void
}): React.JSX.Element {
  if (p.carregando)
    return (
      <div className="mt-10 flex justify-center text-suave" role="status">
        <Girando className="h-6 w-6" />
      </div>
    )
  if (p.itens.length === 0) return <Vazio texto="Você ainda não pediu nenhuma linkagem." />
  return (
    <ul className="cartao animate-surgir divide-y divide-linha overflow-hidden">
      {p.itens.map((l) => (
        <li key={l.id}>
          <button
            type="button"
            onClick={() => p.aoAbrir(l)}
            className="grid w-full grid-cols-[100px_1fr_auto_auto] items-center gap-6 px-6 py-4 text-left transition-colors hover:bg-nevoa"
          >
            <Placa placa={l.placa} />
            <span className="min-w-0">
              <span className="block truncate font-semibold text-vw">
                {l.origem ? descricaoVeiculo(l) : `Cliente ${l.cliente}`}
              </span>
              <span className="block text-sm text-suave">
                Cliente {l.cliente} · {l.loja.codigo} {l.loja.nome} ·{' '}
                {new Date(l.created_at).toLocaleDateString('pt-BR')}
              </span>
            </span>
            <span className="numeros text-right font-semibold text-vw">
              {formatarReais(l.valor_aprovado ?? l.valor_avaliado)}
            </span>
            <StatusPill status={l.status} />
          </button>
        </li>
      ))}
    </ul>
  )
}
