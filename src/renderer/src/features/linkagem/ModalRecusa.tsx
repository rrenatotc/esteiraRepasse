import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { traduzirErroLinkagem, type Linkagem } from '@shared/linkagem'
import { Button, Girando } from '@renderer/components/ui/button'
import { CHAVES_LINKAGEM, recusarLinkagem } from './api'

export function ModalRecusa({
  linkagem,
  aoFechar
}: {
  linkagem: Linkagem
  aoFechar: () => void
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const campo = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    campo.current?.focus()
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !enviando) aoFechar()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aoFechar, enviando])

  async function recusar(): Promise<void> {
    if (!motivo.trim()) return setErro('Escreva o motivo. O vendedor vai ver.')
    setEnviando(true)
    try {
      await recusarLinkagem(linkagem.id, motivo)
      void queryClient.invalidateQueries({ queryKey: CHAVES_LINKAGEM.tudo })
      aoFechar()
    } catch (e) {
      setErro(traduzirErroLinkagem(e).message)
      setEnviando(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-vw/30 p-6"
      onMouseDown={() => !enviando && aoFechar()}
    >
      <div
        role="dialog"
        aria-modal
        aria-labelledby="titulo-recusa"
        className="w-full max-w-[440px] animate-surgir rounded-3xl bg-white p-8 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h3 id="titulo-recusa" className="font-display text-xl font-semibold text-vw">
          Recusar linkagem #{linkagem.id}
        </h3>
        <p className="mt-1 text-sm text-suave">O motivo aparece para o vendedor.</p>
        <textarea
          ref={campo}
          value={motivo}
          maxLength={500}
          onChange={(e) => {
            setMotivo(e.target.value)
            setErro(null)
          }}
          rows={4}
          placeholder="Ex.: cliente já tem avaliação ativa nesta loja."
          className="mt-5 w-full resize-none rounded-xl border border-linha p-4 text-[15px] outline-none focus:border-vw-acao"
        />
        {erro && (
          <p className="mt-2 text-sm font-medium text-erro" role="alert">
            {erro}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button variante="fantasma" onClick={aoFechar} disabled={enviando}>
            Voltar
          </Button>
          <Button variante="perigo" onClick={() => void recusar()} disabled={enviando}>
            {enviando && <Girando />}
            Recusar
          </Button>
        </div>
      </div>
    </div>
  )
}
