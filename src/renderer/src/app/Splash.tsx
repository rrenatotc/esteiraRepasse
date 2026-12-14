// Abertura com o logo da Carburgo. Só roda uma vez por abertura do app.
import { useEffect } from 'react'
import logo from '@renderer/assets/logo-carburgo.png'

const DURACAO_MS = 1800

export function Splash({ aoTerminar }: { aoTerminar: () => void }): React.JSX.Element {
  useEffect(() => {
    const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(aoTerminar, reduzir ? 250 : DURACAO_MS)
    return () => clearTimeout(t)
  }, [aoTerminar])

  // O emblema fica em ~40% da altura da imagem; o anel é centrado nele.
  return (
    <div className="splash fixed inset-0 z-50 grid place-items-center bg-white" aria-label="Carburgo" role="img">
      <div className="relative h-[260px] w-[260px]">
        <img src={logo} alt="" draggable={false} className="splash-logo h-full w-full select-none" />
        <svg className="pointer-events-none absolute inset-0" viewBox="0 0 260 260" aria-hidden>
          <circle
            className="splash-anel"
            cx="130"
            cy="103.5"
            r="38"
            fill="none"
            stroke="#00B0F0"
            strokeWidth="1.6"
            strokeLinecap="round"
            transform="rotate(-90 130 103.5)"
          />
        </svg>
      </div>
    </div>
  )
}
