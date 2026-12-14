import type { ReactNode } from 'react'
import { cn } from '@renderer/lib/utils'

/** Cabeçalho + corpo padrão das telas. `estreita` para telas de coluna central. */
export function Pagina({
  titulo,
  descricao,
  acoes,
  estreita = false,
  children
}: {
  titulo: string
  descricao?: ReactNode
  acoes?: ReactNode
  estreita?: boolean
  children: ReactNode
}): React.JSX.Element {
  return (
    <div className={cn('animate-surgir px-10 py-8', estreita && 'mx-auto max-w-[760px]')}>
      <header className="mb-7 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] leading-tight font-semibold text-vw">{titulo}</h1>
          {descricao && <p className="mt-1 text-[14px] text-suave">{descricao}</p>}
        </div>
        {acoes && <div className="flex shrink-0 items-center gap-2">{acoes}</div>}
      </header>
      {children}
    </div>
  )
}
