// Erro inesperado numa tela: mostra um aviso com "Recarregar" em vez da
// página de erro padrão do React Router, e registra no log do app.
import { useEffect } from 'react'
import { useRouteError } from 'react-router-dom'
import { Button } from '@renderer/components/ui/button'

export function ErroTela(): React.JSX.Element {
  const erro = useRouteError()
  const detalhe = erro instanceof Error ? erro.message : String(erro)
  useEffect(() => {
    console.error('Erro na tela', erro)
  }, [erro])
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
      <h1 className="text-[17px] font-semibold">Algo deu errado nesta tela</h1>
      <p className="max-w-md text-grafite">
        Nenhum dado foi perdido. Recarregue para continuar; se acontecer de novo, avise o repasse
        com o texto abaixo.
      </p>
      <code className="max-w-xl truncate rounded-sm border border-linha bg-papel px-3 py-1.5 text-[12px] text-grafite">
        {detalhe}
      </code>
      <Button onClick={() => window.location.reload()}>Recarregar</Button>
    </div>
  )
}
