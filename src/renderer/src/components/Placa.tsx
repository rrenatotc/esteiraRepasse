// A placa Mercosul é o elemento memorável do app (seção 8): fundo branco,
// faixa azul com "BRASIL", borda escura, tipografia condensada.
import { forwardRef, type InputHTMLAttributes } from 'react'
import { normalizarPlaca } from '@shared/placa'
import { cn } from '@renderer/lib/utils'

function Faixa({ grande }: { grande: boolean }): React.JSX.Element {
  return (
    <div
      aria-hidden
      className={cn(
        'flex items-center justify-center bg-vw-acao font-semibold tracking-[0.2em] text-white',
        grande ? 'h-6 text-[11px]' : 'h-[9px] text-[6px] leading-none'
      )}
    >
      BRASIL
    </div>
  )
}

/** Placa inline, para listas e detalhes. */
export function Placa({ placa, className }: { placa: string; className?: string }): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex w-[88px] flex-col overflow-hidden rounded-md border border-vw/25 bg-white align-middle shadow-[0_1px_0_rgba(0,30,80,0.04)]',
        className
      )}
    >
      <Faixa grande={false} />
      <span className="tipo-placa text-center text-[15px] leading-[20px] text-vw">{placa}</span>
    </span>
  )
}

/** Campo de placa grande (consulta pública e passo 1 do wizard). */
export const PlacaInput = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
    value: string
    onValueChange: (placa: string) => void
  }
>(function PlacaInput({ value, onValueChange, className, ...props }, ref) {
  return (
    <div
      className={cn(
        'flex w-[340px] flex-col overflow-hidden rounded-2xl border-[1.5px] border-vw/30 bg-white shadow-[0_8px_24px_-12px_rgba(0,30,80,0.25)] transition-[border-color,box-shadow]',
        'hover:border-vw/50 focus-within:border-vw-acao focus-within:ring-4 focus-within:ring-vw-acao/15',
        className
      )}
    >
      <Faixa grande />
      <input
        ref={ref}
        value={value}
        onChange={(e) => onValueChange(normalizarPlaca(e.target.value).slice(0, 7))}
        maxLength={8}
        autoComplete="off"
        spellCheck={false}
        placeholder="ABC1D23"
        className="tipo-placa h-[76px] w-full bg-transparent text-center text-[52px] leading-none text-vw placeholder:text-linha focus:outline-none"
        {...props}
      />
    </div>
  )
})
