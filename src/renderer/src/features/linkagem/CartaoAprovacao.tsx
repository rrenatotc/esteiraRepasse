// Um pedido na mesa: dados do carro, avisos, valor editável e decisão.
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  AVALIACAO_VENCIDA,
  avaliacaoVencida,
  diferencaPercentual,
  formatarReais,
  traduzirErroLinkagem,
  type Linkagem
} from '@shared/linkagem'
import { Placa } from '@renderer/components/Placa'
import { Button, Girando } from '@renderer/components/ui/button'
import { aprovarLinkagem, CHAVES_LINKAGEM, reenviarLinkagem } from './api'
import { Aviso, CampoValor, StatusPill } from './componentes'
import { descricaoVeiculo, detalhesVeiculo } from './veiculo'
import { ModalRecusa } from './ModalRecusa'

const LIMITE_DIFERENCA = 15

export function CartaoAprovacao({ linkagem: l }: { linkagem: Linkagem }): React.JSX.Element {
  const queryClient = useQueryClient()
  const [valor, setValor] = useState(l.valor_aprovado ?? l.valor_avaliado ?? 0)
  const [confirmarDiferenca, setConfirmarDiferenca] = useState(false)
  const [confirmarVencida, setConfirmarVencida] = useState(false)
  const [ocupado, setOcupado] = useState<'aprovar' | 'reenviar' | null>(null)
  const [recusando, setRecusando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const vencida = avaliacaoVencida(l.validade_origem)
  const diferenca = l.valor_avaliado ? diferencaPercentual(l.valor_avaliado, valor) : 0
  const diferencaGrande = Math.abs(diferenca) > LIMITE_DIFERENCA
  const comErro = l.status === 'erro'
  const clienteDiferente = l.origem?.cliente_origem != null && l.origem.cliente_origem !== l.cliente

  const atualizar = (): void =>
    void queryClient.invalidateQueries({ queryKey: CHAVES_LINKAGEM.tudo })

  async function aprovar(): Promise<void> {
    if (ocupado) return
    if (!(valor > 0)) return setErro('Informe um valor maior que zero.')
    if (vencida && !confirmarVencida) return setErro('Marque a confirmação da avaliação vencida.')
    if (diferencaGrande && !confirmarDiferenca) return setConfirmarDiferenca(true)
    setOcupado('aprovar')
    setErro(null)
    try {
      await aprovarLinkagem(l.id, valor, confirmarVencida)
      atualizar()
    } catch (e) {
      const t = traduzirErroLinkagem(e)
      setErro(
        t.codigo === AVALIACAO_VENCIDA
          ? 'A avaliação venceu. Marque a confirmação para seguir.'
          : t.message
      )
      setOcupado(null)
    }
  }

  async function reenviar(): Promise<void> {
    if (ocupado) return
    setOcupado('reenviar')
    setErro(null)
    try {
      await reenviarLinkagem(l.id)
      atualizar()
    } catch (e) {
      setErro(traduzirErroLinkagem(e).message)
      setOcupado(null)
    }
  }

  return (
    <article className="cartao animate-surgir overflow-hidden">
      <div className="grid grid-cols-[1fr_300px]">
        <div className="space-y-5 p-6">
          <div className="flex items-start gap-5">
            <Placa placa={l.placa} />
            <div className="min-w-0 flex-1">
              <p className="leading-snug font-semibold text-vw">
                {l.origem ? descricaoVeiculo(l) : 'Veículo ainda sem dados'}
              </p>
              <p className="mt-0.5 text-sm text-suave">{detalhesVeiculo(l).join(' · ')}</p>
            </div>
            {comErro && <StatusPill status="erro" />}
          </div>

          <dl className="grid grid-cols-4 gap-4 text-sm">
            <Dado rotulo="Cliente">{l.cliente}</Dado>
            <Dado rotulo="Linkar em">
              {l.loja.codigo} {l.loja.nome}
            </Dado>
            <Dado rotulo="Origem">
              {l.origem_avaliacao ? `Aval. ${l.origem_avaliacao} · emp. ${l.origem_empresa}` : '—'}
            </Dado>
            <Dado rotulo="Validade">
              {l.validade_origem ? (
                <span
                  className={
                    vencida ? 'rounded-md bg-erro-fundo px-1.5 py-0.5 font-semibold text-erro' : ''
                  }
                >
                  {new Date(l.validade_origem.slice(0, 10) + 'T12:00:00').toLocaleDateString(
                    'pt-BR'
                  )}
                  {vencida && ' · vencida'}
                </span>
              ) : (
                '—'
              )}
            </Dado>
          </dl>

          {(l.avisos.length > 0 || clienteDiferente) && (
            <ul className="space-y-1.5">
              {clienteDiferente && !l.avisos.some((a) => a.includes('cliente')) && (
                <AvisoLinha>
                  A avaliação de origem é do cliente {l.origem?.cliente_origem}, não do {l.cliente}.
                </AvisoLinha>
              )}
              {l.avisos.map((a) => (
                <AvisoLinha key={a}>{a}</AvisoLinha>
              ))}
            </ul>
          )}
          {comErro && l.motivo && <Aviso tom="erro">{l.motivo}</Aviso>}
          {l.solicitante_nome && (
            <p className="text-xs text-suave">
              Pedido por {l.solicitante_nome} em {new Date(l.created_at).toLocaleString('pt-BR')}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-4 border-l border-linha bg-nevoa/60 p-6">
          {comErro ? (
            <>
              <p className="text-sm text-suave">
                Corrija o problema no Bravos (se for o caso) e reenvie. O valor aprovado é mantido
                {l.valor_aprovado != null && (
                  <strong className="text-vw"> ({formatarReais(l.valor_aprovado)})</strong>
                )}
                .
              </p>
              <div className="mt-auto space-y-2">
                <Button
                  className="w-full"
                  tamanho="lg"
                  onClick={() => void reenviar()}
                  disabled={!!ocupado}
                >
                  {ocupado === 'reenviar' && <Girando />}
                  Reenviar
                </Button>
                <Button
                  className="w-full"
                  tamanho="lg"
                  variante="perigo"
                  onClick={() => setRecusando(true)}
                  disabled={!!ocupado}
                >
                  Recusar
                </Button>
              </div>
              {erro && (
                <p className="text-xs font-medium text-erro" role="alert">
                  {erro}
                </p>
              )}
            </>
          ) : (
            <>
              <div>
                <p className="text-xs font-semibold tracking-wider text-suave uppercase">
                  Valor avaliado
                </p>
                <p className="numeros font-display text-lg font-semibold text-suave">
                  {formatarReais(l.valor_avaliado)}
                </p>
              </div>
              <CampoValor
                rotulo="Valor a gravar"
                valor={valor}
                desabilitado={!!ocupado}
                aoMudar={(v) => {
                  setValor(v)
                  setConfirmarDiferenca(false)
                  setErro(null)
                }}
              />
              {diferencaGrande && (
                <p className="text-xs font-medium text-atencao">
                  {Math.abs(diferenca).toFixed(0)}% {diferenca < 0 ? 'abaixo' : 'acima'} do
                  avaliado.
                  {confirmarDiferenca && ' Clique de novo para confirmar.'}
                </p>
              )}
              {vencida && (
                <label className="flex items-start gap-2 text-xs text-erro">
                  <input
                    type="checkbox"
                    checked={confirmarVencida}
                    onChange={(e) => setConfirmarVencida(e.target.checked)}
                    className="mt-0.5 accent-[#c4281c]"
                  />
                  A avaliação venceu. Confirmo o valor e gravo com nova validade de 30 dias.
                </label>
              )}
              {erro && (
                <p className="text-xs font-medium text-erro" role="alert">
                  {erro}
                </p>
              )}
              <div className="mt-auto space-y-2">
                <Button
                  className="w-full"
                  tamanho="lg"
                  onClick={() => void aprovar()}
                  disabled={!!ocupado || (vencida && !confirmarVencida)}
                >
                  {ocupado === 'aprovar' && <Girando />}
                  {confirmarDiferenca ? 'Confirmar aprovação' : 'Aprovar e linkar'}
                </Button>
                <Button
                  className="w-full"
                  tamanho="lg"
                  variante="secundario"
                  onClick={() => setRecusando(true)}
                  disabled={!!ocupado}
                >
                  Recusar
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
      {recusando && <ModalRecusa linkagem={l} aoFechar={() => setRecusando(false)} />}
    </article>
  )
}

function Dado({
  rotulo,
  children
}: {
  rotulo: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wider text-suave uppercase">{rotulo}</dt>
      <dd className="mt-1 font-semibold text-vw">{children}</dd>
    </div>
  )
}

function AvisoLinha({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <li className="flex gap-2 text-sm text-atencao">
      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      {children}
    </li>
  )
}
