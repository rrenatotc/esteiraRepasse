import { prazoLiberacao } from '@shared/fila'
import type { StatusDemanda } from '@shared/tipos'
import { cn } from '@renderer/lib/utils'

const COR = {
  aguardando: 'text-grafite',
  hoje: 'font-medium text-status-em-proposta',
  liberado: 'font-medium text-status-faturada'
}

/** "libera em 3 dias" / "libera hoje" / "liberado", só com a proposta emitida em diante. */
export function SeloPrazo({
  dataLiberacao,
  status,
  agora,
  className
}: {
  dataLiberacao: string | null
  status: StatusDemanda
  agora: Date
  className?: string
}): React.JSX.Element | null {
  if (status !== 'proposta_emitida' && status !== 'faturada') return null
  const p = prazoLiberacao(dataLiberacao, agora)
  if (!p) return null
  return (
    <span className={cn('numeros text-[12px] whitespace-nowrap', COR[p.tom], className)}>
      {p.rotulo}
    </span>
  )
}
