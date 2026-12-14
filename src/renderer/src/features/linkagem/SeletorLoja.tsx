import type { LojaLinkagem } from '@shared/linkagem'
import { Girando } from '@renderer/components/ui/button'
import { cn } from '@renderer/lib/utils'

export function SeletorLoja(p: {
  lojas: LojaLinkagem[] | null
  escolhida: LojaLinkagem | null
  aoEscolher: (l: LojaLinkagem) => void
  aoConfirmar: () => void
}): React.JSX.Element {
  if (!p.lojas)
    return (
      <div className="flex items-center gap-2 text-suave" role="status">
        <Girando /> Carregando lojas…
      </div>
    )
  return (
    <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Loja">
      {p.lojas.map((l) => {
        const ativa = p.escolhida?.id === l.id
        return (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={ativa}
            onClick={() => p.aoEscolher(l)}
            onDoubleClick={() => {
              p.aoEscolher(l)
              p.aoConfirmar()
            }}
            className={cn(
              'rounded-xl border px-3.5 py-3 text-left transition-all',
              ativa
                ? 'border-vw bg-vw text-white shadow-md'
                : 'border-linha bg-white text-vw hover:border-vw/40'
            )}
          >
            <span
              className={cn('block text-xs font-semibold', ativa ? 'text-white/70' : 'text-suave')}
            >
              {l.codigo}
            </span>
            <span className="block text-[15px] leading-tight font-semibold">{l.nome}</span>
          </button>
        )
      })}
    </div>
  )
}
