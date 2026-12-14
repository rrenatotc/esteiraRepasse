import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@renderer/lib/utils'

// Botões em pílula, como na Linkagem. Primário azul VW; um primário por tela.
export const botao = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 cursor-default select-none',
  {
    variants: {
      variante: {
        primario: 'bg-vw-acao text-white hover:bg-vw-acao-hover',
        secundario: 'border border-linha bg-superficie text-vw hover:border-vw/40',
        fantasma: 'text-vw-acao hover:bg-nevoa',
        perigo: 'border border-erro/30 bg-superficie text-erro hover:bg-erro-fundo'
      },
      tamanho: {
        md: 'h-10 px-5',
        sm: 'h-8 px-3.5 text-[13px]',
        lg: 'h-11 px-6 text-[15px]',
        icone: 'h-9 w-9'
      }
    },
    defaultVariants: { variante: 'primario', tamanho: 'md' }
  }
)

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof botao>

export function Button({ className, variante, tamanho, type = 'button', ...props }: ButtonProps): React.JSX.Element {
  return <button type={type} className={cn(botao({ variante, tamanho }), className)} {...props} />
}

export function Girando({ className = 'h-4 w-4' }: { className?: string }): React.JSX.Element {
  return (
    <svg className={cn('girando', className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}
