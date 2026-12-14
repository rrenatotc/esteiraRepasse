// Assistente em 4 passos (cliente, placa, loja, enviar); depois, o status ao vivo.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  problemaNaPlaca,
  traduzirErroLinkagem,
  type Linkagem,
  type LojaLinkagem
} from '@shared/linkagem'
import { Placa, PlacaInput } from '@renderer/components/Placa'
import { Button, Girando } from '@renderer/components/ui/button'
import { useOnline } from '@renderer/hooks/useOnline'
import { cn } from '@renderer/lib/utils'
import { CHAVES_LINKAGEM, listarLojasLinkagem, solicitarLinkagem } from './api'
import { Aviso } from './componentes'
import { SOMBRA_CARTAO } from './veiculo'
import { SeletorLoja } from './SeletorLoja'
import { StatusLinkagem } from './StatusLinkagem'

const PASSOS = ['Cliente', 'Placa', 'Loja', 'Enviar'] as const

export function NovaLinkagem(p: {
  aberto: Linkagem | null
  aoEnviar: (l: Linkagem) => void
  aoNova: () => void
}): React.JSX.Element {
  if (p.aberto) return <StatusLinkagem linkagem={p.aberto} aoNova={p.aoNova} />
  return <Assistente aoEnviar={p.aoEnviar} />
}

function Assistente({ aoEnviar }: { aoEnviar: (l: Linkagem) => void }): React.JSX.Element {
  const queryClient = useQueryClient()
  const online = useOnline()
  const [passo, setPasso] = useState(0)
  const [direcao, setDirecao] = useState<'direita' | 'esquerda'>('direita')
  const [cliente, setCliente] = useState('')
  const [placa, setPlaca] = useState('')
  const [loja, setLoja] = useState<LojaLinkagem | null>(null)
  const [tentouAvancar, setTentouAvancar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const lojas = useQuery({
    queryKey: CHAVES_LINKAGEM.lojas,
    queryFn: listarLojasLinkagem,
    staleTime: 10 * 60_000
  })

  useEffect(() => {
    entrada.current?.focus()
  }, [passo])

  const problema =
    passo === 0
      ? cliente.length === 0
        ? 'Informe o código do cliente no Bravos.'
        : null
      : passo === 1
        ? problemaNaPlaca(placa)
        : passo === 2 && !loja
          ? 'Escolha a loja.'
          : null

  function ir(novo: number): void {
    setErro(null)
    setTentouAvancar(false)
    setDirecao(novo > passo ? 'direita' : 'esquerda')
    setPasso(novo)
  }

  function avancar(): void {
    if (problema) return setTentouAvancar(true)
    if (passo < 3) ir(passo + 1)
  }

  async function enviar(): Promise<void> {
    if (!loja || enviando) return
    if (!online) return setErro('Sem internet. Espere a conexão voltar para enviar.')
    setEnviando(true)
    setErro(null)
    try {
      const nova = await solicitarLinkagem(Number(cliente), placa, loja.codigo)
      void queryClient.invalidateQueries({ queryKey: CHAVES_LINKAGEM.tudo })
      aoEnviar(nova)
    } catch (e) {
      setErro(traduzirErroLinkagem(e).message)
      setEnviando(false)
    }
  }

  return (
    <section className="mx-auto max-w-[640px]">
      <Indicador passo={passo} aoIr={(i) => i < passo && ir(i)} />

      <div
        className={cn(
          'mt-6 overflow-hidden rounded-3xl border border-linha bg-white',
          SOMBRA_CARTAO
        )}
      >
        <form
          key={passo}
          className={cn(
            'p-10',
            direcao === 'direita' ? 'animate-entrar-direita' : 'animate-entrar-esquerda'
          )}
          onSubmit={(e) => {
            e.preventDefault()
            if (passo === 3) void enviar()
            else avancar()
          }}
          noValidate
        >
          {passo === 0 && (
            <Passo titulo="Código do cliente" ajuda="O código do cadastro do cliente no Bravos.">
              <input
                ref={entrada}
                inputMode="numeric"
                value={cliente}
                onChange={(e) =>
                  setCliente(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 10))
                }
                placeholder="Ex.: 1520916"
                aria-label="Código do cliente"
                className="numeros h-16 w-full rounded-2xl border border-linha px-5 font-display text-3xl font-semibold tracking-wide text-vw outline-none transition-colors placeholder:text-linha focus:border-vw-acao"
              />
            </Passo>
          )}

          {passo === 1 && (
            <Passo titulo="Placa do veículo" ajuda="Padrão antigo ou Mercosul.">
              <div className="flex justify-center">
                <PlacaInput
                  ref={entrada}
                  value={placa}
                  onValueChange={setPlaca}
                  aria-label="Placa"
                />
              </div>
            </Passo>
          )}

          {passo === 2 && (
            <Passo titulo="Loja a ser linkada" ajuda="Onde a avaliação vai ser criada no Bravos.">
              {lojas.error ? (
                <Aviso tom="erro">{traduzirErroLinkagem(lojas.error).message}</Aviso>
              ) : (
                <SeletorLoja
                  lojas={lojas.data ?? null}
                  escolhida={loja}
                  aoEscolher={setLoja}
                  aoConfirmar={() => ir(3)}
                />
              )}
            </Passo>
          )}

          {passo === 3 && loja && (
            <Passo
              titulo="Confira e envie"
              ajuda="O sistema consulta o Bravos e manda para a mesa de avaliação."
            >
              <dl className="divide-y divide-linha rounded-2xl border border-linha">
                <Linha rotulo="Cliente" aoEditar={() => ir(0)}>
                  <span className="numeros font-display text-xl font-semibold text-vw">
                    {cliente}
                  </span>
                </Linha>
                <Linha rotulo="Placa" aoEditar={() => ir(1)}>
                  <Placa placa={placa} />
                </Linha>
                <Linha rotulo="Loja" aoEditar={() => ir(2)}>
                  <span className="font-semibold text-vw">
                    {loja.codigo} <span className="font-normal text-suave">·</span> {loja.nome}
                  </span>
                </Linha>
              </dl>
            </Passo>
          )}

          {tentouAvancar && problema && (
            <p className="mt-3 text-sm font-medium text-erro" role="alert">
              {problema}
            </p>
          )}
          {erro && (
            <div className="mt-5">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}

          <div className="mt-10 flex items-center justify-between">
            {passo > 0 ? (
              <Button
                variante="fantasma"
                tamanho="lg"
                onClick={() => ir(passo - 1)}
                disabled={enviando}
              >
                Voltar
              </Button>
            ) : (
              <span />
            )}
            {passo < 3 ? (
              <Button type="submit" tamanho="lg">
                Continuar
              </Button>
            ) : (
              <Button type="submit" tamanho="lg" disabled={enviando}>
                {enviando && <Girando />}
                Enviar linkagem
              </Button>
            )}
          </div>
        </form>
      </div>
    </section>
  )
}

function Indicador({
  passo,
  aoIr
}: {
  passo: number
  aoIr: (i: number) => void
}): React.JSX.Element {
  return (
    <ol className="grid grid-cols-4 gap-3" aria-label="Etapas">
      {PASSOS.map((nome, i) => (
        <li key={nome}>
          <button
            type="button"
            onClick={() => aoIr(i)}
            disabled={i >= passo}
            aria-current={i === passo ? 'step' : undefined}
            className="w-full text-left disabled:cursor-default"
          >
            <span className="block h-1 overflow-hidden rounded-full bg-linha">
              <span
                className="block h-full rounded-full bg-vw transition-[width] duration-500 ease-out"
                style={{ width: i <= passo ? '100%' : '0%' }}
              />
            </span>
            <span
              className={cn(
                'mt-2 block text-xs font-semibold',
                i <= passo ? 'text-vw' : 'text-suave'
              )}
            >
              {i + 1}. {nome}
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

function Passo({
  titulo,
  ajuda,
  children
}: {
  titulo: string
  ajuda: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div>
      <h2 className="font-display text-[28px] font-semibold tracking-tight text-vw">{titulo}</h2>
      <p className="mt-1 mb-7 text-[15px] text-suave">{ajuda}</p>
      {children}
    </div>
  )
}

function Linha({
  rotulo,
  aoEditar,
  children
}: {
  rotulo: string
  aoEditar: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <dt className="w-20 text-xs font-semibold tracking-wider text-suave uppercase">{rotulo}</dt>
      <dd className="flex-1">{children}</dd>
      <button
        type="button"
        onClick={aoEditar}
        className="text-sm font-semibold text-vw-acao hover:underline"
      >
        Alterar
      </button>
    </div>
  )
}
