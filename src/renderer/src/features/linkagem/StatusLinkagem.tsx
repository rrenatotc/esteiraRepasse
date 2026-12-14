// Linha do tempo do pedido, atualizada ao vivo. O vendedor vê "mesa de avaliação", nunca quem aprova.
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { traduzirErroLinkagem, type Linkagem } from '@shared/linkagem'
import { Placa } from '@renderer/components/Placa'
import { Button, Girando } from '@renderer/components/ui/button'
import { useAuth } from '@renderer/app/auth'
import { cn } from '@renderer/lib/utils'
import { cancelarLinkagem, CHAVES_LINKAGEM } from './api'
import { Aviso, Veiculo } from './componentes'
import { SOMBRA_CARTAO } from './veiculo'

type Estado = 'feito' | 'agora' | 'depois' | 'falhou'

interface Etapa {
  titulo: string
  estado: Estado
  texto?: React.ReactNode
}

function hora(iso: string | null): string {
  return iso
    ? new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    : ''
}

function etapas(l: Linkagem): Etapa[] {
  const s = l.status
  const passou = (lista: string[]): boolean => lista.includes(s)
  const erro = s === 'erro'
  const consultou =
    l.origem != null || passou(['aguardando_aprovacao', 'aprovada', 'gravando', 'linkada'])

  return [
    { titulo: 'Pedido enviado', estado: 'feito', texto: hora(l.created_at) },
    {
      titulo: 'Consulta no Bravos',
      estado: s === 'consultando' ? 'agora' : consultou ? 'feito' : erro ? 'falhou' : 'depois',
      texto:
        s === 'consultando'
          ? 'Buscando a avaliação desta placa…'
          : consultou && l.origem_avaliacao
            ? `Avaliação ${l.origem_avaliacao} (empresa ${l.origem_empresa})`
            : undefined
    },
    {
      titulo: 'Aprovação',
      estado:
        s === 'aguardando_aprovacao'
          ? 'agora'
          : passou(['aprovada', 'gravando', 'linkada'])
            ? 'feito'
            : s === 'recusada' && consultou
              ? 'falhou'
              : 'depois',
      texto:
        s === 'aguardando_aprovacao'
          ? 'Com a mesa de avaliação para aprovar o valor.'
          : l.aprovado_em
            ? hora(l.aprovado_em)
            : undefined
    },
    {
      titulo: 'Linkada no Bravos',
      estado:
        s === 'linkada'
          ? 'feito'
          : passou(['aprovada', 'gravando'])
            ? 'agora'
            : erro && l.valor_aprovado != null
              ? 'falhou'
              : 'depois',
      texto:
        s === 'linkada' ? (
          <>
            Avaliação nº <strong className="text-vw">{l.avaliacao_bravos}</strong> na loja{' '}
            {l.loja.codigo}
          </>
        ) : passou(['aprovada', 'gravando']) ? (
          'Gravando no Bravos…'
        ) : undefined
    }
  ]
}

export function StatusLinkagem({
  linkagem: l,
  aoNova
}: {
  linkagem: Linkagem
  aoNova: () => void
}): React.JSX.Element {
  const { perfil } = useAuth()
  const queryClient = useQueryClient()
  const [cancelando, setCancelando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const podeCancelar =
    l.solicitante === perfil?.id && ['consultando', 'aguardando_aprovacao'].includes(l.status)

  async function cancelar(): Promise<void> {
    setCancelando(true)
    setErro(null)
    try {
      await cancelarLinkagem(l.id)
      void queryClient.invalidateQueries({ queryKey: CHAVES_LINKAGEM.tudo })
    } catch (e) {
      setErro(traduzirErroLinkagem(e).message)
    } finally {
      setCancelando(false)
    }
  }

  return (
    <section className="mx-auto max-w-[640px] animate-surgir">
      <div className={cn('rounded-3xl border border-linha bg-white p-10', SOMBRA_CARTAO)}>
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-suave uppercase">
              Linkagem #{l.id}
            </p>
            <h2 className="mt-1 font-display text-[24px] font-semibold tracking-tight text-vw">
              Cliente {l.cliente} <span className="text-suave">→</span> {l.loja.codigo}{' '}
              {l.loja.nome}
            </h2>
          </div>
          <Placa placa={l.placa} />
        </div>

        <ol className="mt-8">
          {etapas(l).map((e, i, todas) => (
            <li key={e.titulo} className="relative flex gap-4 pb-7 last:pb-0">
              {i < todas.length - 1 && (
                <span
                  className={cn(
                    'absolute top-7 left-[11px] h-[calc(100%-28px)] w-0.5',
                    e.estado === 'feito' ? 'bg-vw' : 'bg-linha'
                  )}
                  aria-hidden
                />
              )}
              <Marcador estado={e.estado} />
              <div className="min-w-0 flex-1 pt-0.5">
                <p
                  className={cn('font-semibold', e.estado === 'depois' ? 'text-suave' : 'text-vw')}
                >
                  {e.titulo}
                </p>
                {e.texto && <p className="mt-0.5 text-sm text-suave">{e.texto}</p>}
              </div>
            </li>
          ))}
        </ol>

        {l.origem && (
          <div className="mt-8">
            <Veiculo linkagem={l} />
          </div>
        )}
        {l.status === 'recusada' && (
          <div className="mt-6">
            <Aviso>
              <strong className="text-vw">Recusada.</strong> {l.motivo ?? 'Pedido cancelado.'}
            </Aviso>
          </div>
        )}
        {l.status === 'erro' && (
          <div className="mt-6">
            <Aviso tom="erro">
              <strong>Não foi possível concluir.</strong> {l.motivo ?? 'Erro desconhecido.'} A mesa
              de avaliação já vê este pedido para resolver.
            </Aviso>
          </div>
        )}
        {erro && (
          <div className="mt-6">
            <Aviso tom="erro">{erro}</Aviso>
          </div>
        )}

        <div className="mt-10 flex items-center justify-between">
          {podeCancelar ? (
            <Button
              variante="fantasma"
              tamanho="lg"
              onClick={() => void cancelar()}
              disabled={cancelando}
            >
              {cancelando && <Girando />}
              Cancelar pedido
            </Button>
          ) : (
            <span />
          )}
          <Button tamanho="lg" onClick={aoNova}>
            Nova linkagem
          </Button>
        </div>
      </div>
    </section>
  )
}

function Marcador({ estado }: { estado: Estado }): React.JSX.Element {
  if (estado === 'agora')
    return (
      <span className="relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-vw-acao ring-2 ring-vw-acao">
        <Girando className="h-3.5 w-3.5" />
      </span>
    )
  if (estado === 'feito')
    return (
      <span className="relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-vw text-white">
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" aria-hidden>
          <path
            d="M3.5 8.5l3 3 6-7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    )
  if (estado === 'falhou')
    return (
      <span className="relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-erro text-white">
        <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" aria-hidden>
          <path
            d="M4 4l8 8M12 4l-8 8"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
    )
  return (
    <span className="relative z-10 h-6 w-6 shrink-0 rounded-full border-2 border-linha bg-white" />
  )
}
