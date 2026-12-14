// Erro inesperado numa tela: mostra um aviso com "Recarregar" em vez da
// página de erro padrão do React Router, e registra no log do app.
import { useEffect } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useRouteError } from 'react-router-dom'
import { Button } from '@renderer/components/ui/button'

export function ErroTela(): React.JSX.Element {
  const erro = useRouteError()
  const detalhe = erro instanceof Error ? erro.message : String(erro)
  useEffect(() => {
    console.error('Erro na tela', erro)
  }, [erro])
  return (
    <div className="animate-surgir flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-erro-fundo text-erro">
        <AlertTriangle className="size-6" aria-hidden />
      </span>
      <h1 className="text-[22px] font-semibold text-vw">Algo deu errado nesta tela</h1>
      <p className="max-w-md text-suave">
        Nenhum dado foi perdido. Recarregue para continuar; se acontecer de novo, avise o repasse
        com o texto abaixo.
      </p>
      <code className="max-w-xl truncate rounded-xl border border-linha bg-superficie px-3.5 py-2 text-[12px] text-suave">
        {detalhe}
      </code>
      <Button onClick={() => window.location.reload()}>Recarregar</Button>
    </div>
  )
}
