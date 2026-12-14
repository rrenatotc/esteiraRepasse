// Peças visuais compartilhadas pelos passos do registro de venda.
// Mesma pegada da Linkagem: um passo por vez, num cartão branco, com
// indicador fino de progresso em cima.
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { forwardRef, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@renderer/lib/utils'

const PASSOS = ['Placa', 'Lojista', 'Valor e loja', 'Revisão']

/** Indicador de progresso: barras finas que se preenchem em azul VW. */
export function Etapas({ atual, passos = PASSOS }: { atual: number; passos?: string[] }): React.JSX.Element {
  return (
    <ol aria-label="Etapas" className="grid gap-3" style={{ gridTemplateColumns: `repeat(${passos.length}, minmax(0, 1fr))` }}>
      {passos.map((nome, i) => (
        <li key={nome} aria-current={i === atual ? 'step' : undefined}>
          <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-linha">
            <span
              className="block h-full rounded-full bg-vw transition-[width] duration-500 ease-out"
              style={{ width: i <= atual ? '100%' : '0%' }}
            />
          </span>
          <span className={cn('mt-2 block text-xs font-semibold', i <= atual ? 'text-vw' : 'text-suave')}>
            <span className="numeros">{i + 1}.</span> {nome}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Cartão do assistente. Troque `chave` a cada passo para a transição lateral. */
export function CartaoPasso({
  chave,
  direcao = 'direita',
  children
}: {
  chave: string | number
  direcao?: 'direita' | 'esquerda'
  children: ReactNode
}): React.JSX.Element {
  return (
    <div className="mt-6 overflow-hidden rounded-3xl border border-linha bg-superficie shadow-[0_1px_2px_rgba(0,30,80,0.04),0_12px_40px_-20px_rgba(0,30,80,0.18)]">
      <div key={chave} className={cn('p-9', direcao === 'direita' ? 'animate-entrar-direita' : 'animate-entrar-esquerda')}>
        {children}
      </div>
    </div>
  )
}

/** Título + explicação de cada passo. */
export function TituloPasso({ titulo, children }: { titulo: ReactNode; children?: ReactNode }): React.JSX.Element {
  return (
    <div className="mb-7">
      <h2 className="text-[24px] leading-tight font-semibold tracking-tight text-vw">{titulo}</h2>
      {children && <p className="mt-1 text-[15px] text-suave">{children}</p>}
    </div>
  )
}

export function Confirmacao({ titulo, children, acao }: { titulo: ReactNode; children?: ReactNode; acao?: ReactNode }): React.JSX.Element {
  return (
    <div className="animate-surgir flex items-center gap-3 rounded-2xl border border-ok/20 bg-ok-fundo px-4 py-3.5">
      <CheckCircle2 className="size-5 shrink-0 text-ok" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-vw">{titulo}</div>
        {children && <div className="text-[13px] text-suave">{children}</div>}
      </div>
      {acao}
    </div>
  )
}

export function Mensagem({ tom, children }: { tom: 'erro' | 'alerta' | 'info'; children: ReactNode }): React.JSX.Element {
  const Icone = tom === 'info' ? Info : AlertTriangle
  return (
    <p
      role={tom === 'info' ? 'status' : 'alert'}
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px]',
        tom === 'erro' && 'border-erro/20 bg-erro-fundo text-erro',
        tom === 'alerta' && 'border-atencao/20 bg-atencao-fundo text-atencao',
        tom === 'info' && 'border-linha bg-nevoa text-suave'
      )}
    >
      <Icone className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

export function Selecao({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>): React.JSX.Element {
  return (
    <select
      className={cn(
        'h-10 w-full rounded-xl border border-linha bg-superficie px-3 text-tinta transition-colors hover:border-vw/30 focus-visible:border-vw-acao focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-vw-acao/12',
        className
      )}
      {...props}
    />
  )
}

export const AreaTexto = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function AreaTexto(
  { className, ...props },
  ref
) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'min-h-20 w-full rounded-xl border border-linha bg-superficie px-3.5 py-2.5 text-tinta placeholder:text-grafite/70 transition-colors hover:border-vw/30 focus-visible:border-vw-acao focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-vw-acao/12',
        className
      )}
      {...props}
    />
  )
})

/** Rodapé do passo: "Voltar" à esquerda, ação principal à direita. */
export function Rodape({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="mt-9 flex items-center justify-end gap-2 border-t border-linha pt-5 [&>*:first-child:not(:last-child)]:mr-auto">
      {children}
    </div>
  )
}
