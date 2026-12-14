// RF02: registrar venda em 3 passos + revisão.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatarDocumento } from '@shared/documento'
import { decimalDeCentavos, formatarCentavos } from '@shared/moeda'
import { CODIGO_DEMANDA, type Demanda } from '@shared/tipos'
import { useAuth } from '@renderer/app/auth'
import { Pagina } from '@renderer/components/Pagina'
import { Placa } from '@renderer/components/Placa'
import { Button, Girando, botao } from '@renderer/components/ui/button'
import { useOnline } from '@renderer/hooks/useOnline'
import { mensagemErro } from '@renderer/lib/erros'
import { jsonPlanilha, PLANILHA_VAZIA, type DadosPlanilha } from '@renderer/features/planilha/dados'
import { listarLojas, registrarVenda } from './api'
import { CartaoPasso, Etapas, Mensagem, Rodape, TituloPasso } from './componentes'
import { PassoLojista, type DadosLojista } from './PassoLojista'
import { descricaoVeiculo, PassoPlaca, type DadosPlaca } from './PassoPlaca'
import { PassoValor, type DadosValor } from './PassoValor'
import { veiculoParaFipe } from '@renderer/features/fipe/api'

interface Rascunho {
  placa: DadosPlaca
  lojista: DadosLojista
  valor: DadosValor
}

function novoRascunho(lojaId: number | null): Rascunho {
  return {
    placa: { placa: '', veiculo: null, manual: null },
    lojista: { documento: '', lojista: null, novo: null },
    valor: { centavos: null, lojaId, observacao: '', planilha: PLANILHA_VAZIA }
  }
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="grid grid-cols-[140px_1fr] items-center gap-4 px-5 py-4">
      <dt className="text-xs font-semibold tracking-wider text-suave uppercase">{rotulo}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  )
}

function ResumoPlanilha({ planilha }: { planilha: DadosPlanilha }): React.JSX.Element {
  const itens = [
    ['Anunciante', planilha.anunciante],
    ['FIPE', planilha.fipe && `R$ ${planilha.fipe}`],
    ['Compra', planilha.valorCompra && `R$ ${planilha.valorCompra}`],
    ['Classificação', planilha.classificacao],
    ['Tipo', planilha.tipoVenda],
    ['Transf. margem', planilha.transfMargem && `R$ ${planilha.transfMargem}`],
    ['Repassador', planilha.repassador]
  ].filter(([, v]) => v)
  if (itens.length === 0) return <span className="text-grafite">Nada preenchido (dá para completar na aba Planilha).</span>
  return (
    <span className="text-[13px]">
      {itens.map(([r, v]) => (
        <span key={r} className="mr-4 inline-block">
          <span className="text-grafite">{r}:</span> <span className="numeros">{v}</span>
        </span>
      ))}
    </span>
  )
}

function Revisao({
  rascunho,
  onEditar,
  onVoltar,
  onRegistrada
}: {
  rascunho: Rascunho
  onEditar: (passo: number) => void
  onVoltar: () => void
  onRegistrada: (d: Demanda) => void
}): React.JSX.Element {
  const online = useOnline()
  const queryClient = useQueryClient()
  const lojas = useQuery({ queryKey: ['lojas', 'ativas'], queryFn: listarLojas, staleTime: Infinity })
  const { placa, lojista, valor } = rascunho
  const veiculo = placa.veiculo ?? placa.manual
  const loja = lojas.data?.find((l) => l.id === valor.lojaId)
  const nomeLojista = lojista.lojista?.razao_social ?? lojista.novo?.razao_social

  const registrar = useMutation({
    mutationFn: () =>
      registrarVenda({
        placa: placa.placa,
        lojaPropostaId: valor.lojaId!,
        valor: decimalDeCentavos(valor.centavos!),
        observacao: valor.observacao,
        veiculoManual: placa.veiculo ? null : placa.manual,
        lojistaId: lojista.lojista?.id ?? null,
        lojistaNovo: lojista.lojista ? null : lojista.novo,
        planilha: jsonPlanilha(valor.planilha ?? PLANILHA_VAZIA)
      }),
    onSuccess: (d) => {
      void queryClient.invalidateQueries({ queryKey: ['vendas'] })
      void queryClient.invalidateQueries({ queryKey: ['planilha'] })
      onRegistrada(d)
    }
  })

  const editar = (passo: number): React.JSX.Element => (
    <button type="button" onClick={() => onEditar(passo)} className="ml-3 text-[13px] font-semibold text-vw-acao hover:underline">
      Alterar
    </button>
  )

  return (
    <div>
      <TituloPasso titulo="Confira antes de enviar">Depois de enviada, a venda vai para a fila do repasse.</TituloPasso>
      <dl className="divide-y divide-linha rounded-2xl border border-linha">
        <Linha rotulo="Veículo">
          <span className="flex items-center gap-3">
            <Placa placa={placa.placa} />
            <span className="truncate">{veiculo && descricaoVeiculo(veiculo)}</span>
            {editar(0)}
          </span>
          {placa.manual && <span className="mt-1 block text-[13px] text-alerta-parado">Cadastro manual, o repasse vai revisar.</span>}
        </Linha>
        <Linha rotulo="Lojista">
          {nomeLojista}
          {editar(1)}
          <span className="numeros block text-[13px] text-grafite">{formatarDocumento(lojista.documento)}</span>
        </Linha>
        <Linha rotulo="Valor de venda">
          <span className="numeros text-[20px] font-semibold text-vw">{formatarCentavos(valor.centavos!)}</span>
          {editar(2)}
        </Linha>
        <Linha rotulo="Loja da proposta">{loja ? `${loja.codigo} ${loja.nome}` : '—'}</Linha>
        {valor.observacao && <Linha rotulo="Observação">{valor.observacao}</Linha>}
        <Linha rotulo="Planilha">
          <ResumoPlanilha planilha={valor.planilha ?? PLANILHA_VAZIA} />
          {editar(2)}
        </Linha>
      </dl>

      <div className="mt-4 flex flex-col gap-2">
        {!online && <Mensagem tom="alerta">Sem internet. A venda não será enviada até a conexão voltar.</Mensagem>}
        {registrar.isError && <Mensagem tom="erro">{mensagemErro(registrar.error)}</Mensagem>}
      </div>

      <Rodape>
        <Button variante="fantasma" onClick={onVoltar} disabled={registrar.isPending}>
          Voltar
        </Button>
        <Button tamanho="lg" onClick={() => registrar.mutate()} disabled={!online || registrar.isPending}>
          {registrar.isPending && <Girando />}
          {registrar.isPending ? 'Enviando…' : 'Registrar venda'}
        </Button>
      </Rodape>
    </div>
  )
}

export function RegistrarVenda(): React.JSX.Element {
  const { perfil } = useAuth()
  const [passo, setPassoAtual] = useState(0)
  const [direcao, setDirecao] = useState<'direita' | 'esquerda'>('direita')
  const [rascunho, setRascunho] = useState<Rascunho>(() => novoRascunho(perfil?.loja_id ?? null))
  const [registrada, setRegistrada] = useState<Demanda | null>(null)

  function setPasso(novo: number): void {
    setDirecao(novo >= passo ? 'direita' : 'esquerda')
    setPassoAtual(novo)
  }

  function recomecar(): void {
    setRascunho(novoRascunho(perfil?.loja_id ?? null))
    setRegistrada(null)
    setDirecao('direita')
    setPassoAtual(0)
  }

  if (registrada) {
    return (
      <Pagina titulo="Registrar venda" estreita>
        <div className="animate-surgir cartao flex flex-col items-center gap-5 px-8 py-12 text-center shadow-[0_12px_40px_-20px_rgba(0,30,80,0.18)]">
          <span className="flex size-16 items-center justify-center rounded-full bg-ok-fundo">
            <CheckCircle2 className="size-8 text-ok" aria-hidden />
          </span>
          <div>
            <h2 className="text-[24px] font-semibold tracking-tight text-vw">Venda registrada: {CODIGO_DEMANDA(registrada.codigo)}</h2>
            <p className="mx-auto mt-2 flex max-w-[440px] flex-wrap items-center justify-center gap-x-2 gap-y-1 text-suave">
              <span>Placa</span> <Placa placa={registrada.placa} /> <span>enviada para a fila do repasse.</span>
              <span>Você recebe um aviso quando o status mudar.</span>
            </p>
          </div>
          <div className="mt-2 flex gap-2">
            <Link to="/app/vendas" className={botao({ variante: 'secundario' })}>
              Ver minhas vendas
            </Link>
            <Button onClick={recomecar}>Registrar outra venda</Button>
          </div>
        </div>
      </Pagina>
    )
  }

  return (
    <Pagina titulo="Registrar venda" descricao="Quatro passos rápidos. A venda só vai para o repasse no final." estreita>
      <Etapas atual={passo} />
      <CartaoPasso chave={passo} direcao={direcao}>
        {passo === 0 && (
          <PassoPlaca
            inicial={rascunho.placa}
            onAvancar={(placa) => {
              setRascunho({ ...rascunho, placa })
              setPasso(1)
            }}
          />
        )}
        {passo === 1 && (
          <PassoLojista
            inicial={rascunho.lojista}
            onVoltar={() => setPasso(0)}
            onAvancar={(lojista) => {
              setRascunho({ ...rascunho, lojista })
              setPasso(2)
            }}
          />
        )}
        {passo === 2 && (
          <PassoValor
            inicial={rascunho.valor}
            veiculoFipe={(() => {
              const v = rascunho.placa.veiculo ?? rascunho.placa.manual
              return v ? veiculoParaFipe(v) : null
            })()}
            onVoltar={() => setPasso(1)}
            onAvancar={(valor) => {
              setRascunho({ ...rascunho, valor })
              setPasso(3)
            }}
          />
        )}
        {passo === 3 && (
          <Revisao rascunho={rascunho} onEditar={setPasso} onVoltar={() => setPasso(2)} onRegistrada={setRegistrada} />
        )}
      </CartaoPasso>
    </Pagina>
  )
}
