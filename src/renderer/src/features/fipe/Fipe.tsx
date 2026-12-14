// Consulta FIPE: qualquer carro, em qualquer mês de referência, comparado com o
// mês anterior. Pela placa (veículo cadastrado na Esteira) ou escolhendo marca,
// modelo e ano. Os dados vêm direto da FIPE oficial pelo main.
import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { normalizarPlaca, placaValida } from '@shared/placa'
import { variacaoFipe, type CandidatoFipe, type PrecoFipe } from '@shared/fipe'
import { Pagina } from '@renderer/components/Pagina'
import { PlacaInput } from '@renderer/components/Placa'
import { Button } from '@renderer/components/ui/button'
import { Campo } from '@renderer/components/ui/campo'
import { buscarPlaca } from '@renderer/features/vendas/api'
import { Mensagem, Selecao } from '@renderer/features/vendas/componentes'
import { mensagemErro } from '@renderer/lib/erros'
import { cn } from '@renderer/lib/utils'
import { nomeMesFipe, reaisFipe, veiculoParaFipe } from './api'

export function Comparacao({
  atual,
  anterior
}: {
  atual: PrecoFipe
  anterior: PrecoFipe | null
}): React.JSX.Element {
  const variacao = variacaoFipe(atual.valor, anterior?.valor)
  return (
    <div className="cartao animate-surgir p-6">
      <p className="text-[17px] font-semibold text-vw">{atual.modelo}</p>
      <p className="numeros mb-5 text-[13px] text-suave">
        {atual.marca} · {atual.anoModelo === 32000 ? '0 km' : atual.anoModelo} · {atual.combustivel}{' '}
        · código FIPE {atual.codigoFipe}
      </p>
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-vw px-5 py-4 text-white">
          <p className="text-[13px] text-white/70">{nomeMesFipe(atual.mes)}</p>
          <p className="numeros text-[26px] leading-9 font-semibold">{reaisFipe(atual.valor)}</p>
        </div>
        <div className="rounded-2xl bg-nevoa px-5 py-4">
          <p className="text-[13px] text-suave">
            {anterior ? nomeMesFipe(anterior.mes) : 'Mês anterior'}
          </p>
          <p className="numeros text-[26px] leading-9 font-semibold text-vw">
            {anterior ? reaisFipe(anterior.valor) : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-nevoa px-5 py-4">
          <p className="text-[13px] text-suave">Diferença</p>
          {variacao === null || !anterior ? (
            <p className="text-[26px] leading-9 text-suave">—</p>
          ) : (
            <p
              className={cn(
                'numeros text-[26px] leading-9 font-semibold text-vw',
                variacao < 0 ? 'text-erro' : variacao > 0 && 'text-status-concluida'
              )}
            >
              {variacao > 0 ? '+' : ''}
              {variacao.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%
              <span className="ml-2 text-[13px] font-normal text-suave">
                {atual.valor - anterior.valor >= 0 ? '+' : '−'}
                {reaisFipe(Math.abs(atual.valor - anterior.valor))}
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

/** Preço de um candidato escolhido, no mês e no anterior. */
function PrecoDoCandidato({
  referencia,
  candidato
}: {
  referencia: number
  candidato: CandidatoFipe
}): React.JSX.Element {
  const precos = useQuery({
    queryKey: ['fipe', 'comparar', referencia, candidato.marca, candidato.modelo, candidato.ano],
    queryFn: () => window.esteira.fipe.comparar(referencia, candidato)
  })
  if (precos.isPending) return <p className="text-suave">Consultando a FIPE…</p>
  if (precos.isError) return <Mensagem tom="erro">{mensagemErro(precos.error)}</Mensagem>
  if (!precos.data.atual)
    return <Mensagem tom="alerta">A FIPE não tem preço desse carro nesse mês.</Mensagem>
  return <Comparacao atual={precos.data.atual} anterior={precos.data.anterior} />
}

function PorPlaca({ referencia }: { referencia: number }): React.JSX.Element {
  const [texto, setTexto] = useState('')
  const [placa, setPlaca] = useState<string | null>(null)
  const [escolhido, setEscolhido] = useState<CandidatoFipe | null>(null)
  const veiculo = useQuery({
    queryKey: ['fipe', 'placa', placa],
    queryFn: () => buscarPlaca(placa!),
    enabled: !!placa
  })
  const v = veiculo.data?.veiculo
  const fipe = useQuery({
    queryKey: ['fipe', 'veiculo', v?.id, referencia],
    queryFn: () => window.esteira.fipe.doVeiculo(veiculoParaFipe(v!, referencia)),
    enabled: !!v
  })

  function buscar(e: FormEvent): void {
    e.preventDefault()
    setEscolhido(null)
    setPlaca(normalizarPlaca(texto))
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={buscar} className="cartao flex w-fit items-end gap-4 p-5">
        <Campo rotulo="Placa">
          {(p) => <PlacaInput {...p} value={texto} onValueChange={setTexto} />}
        </Campo>
        <Button type="submit" tamanho="lg" disabled={!placaValida(texto)}>
          Consultar
        </Button>
      </form>
      {veiculo.isPending && placa && <p className="text-suave">Procurando o veículo…</p>}
      {veiculo.isError && <Mensagem tom="erro">{mensagemErro(veiculo.error)}</Mensagem>}
      {veiculo.data && !v && (
        <Mensagem tom="alerta">
          Essa placa não está cadastrada na Esteira. Use a aba Escolher o carro.
        </Mensagem>
      )}
      {v && (
        <p className="text-suave">
          {v.marca} {v.modelo} {v.ano_modelo ? `· ${v.ano_modelo}` : ''}
        </p>
      )}
      {fipe.isPending && v && <p className="text-suave">Procurando o carro na FIPE…</p>}
      {fipe.isError && <Mensagem tom="erro">{mensagemErro(fipe.error)}</Mensagem>}
      {fipe.data?.ok && !escolhido && (
        <Comparacao atual={fipe.data.atual} anterior={fipe.data.anterior} />
      )}
      {fipe.data && !fipe.data.ok && <Mensagem tom="alerta">{fipe.data.motivo}</Mensagem>}
      {fipe.data && fipe.data.candidatos.length > 1 && (
        <div className="max-w-[560px]">
          <Campo rotulo="Versão na FIPE">
            {(p) => (
              <Selecao
                {...p}
                value={escolhido ? `${escolhido.modelo}|${escolhido.ano}` : ''}
                onChange={(e) => {
                  const c =
                    fipe.data!.candidatos.find((x) => `${x.modelo}|${x.ano}` === e.target.value) ??
                    null
                  setEscolhido(c)
                  if (c && v?.ano_modelo)
                    void window.esteira.fipe.lembrar(veiculoParaFipe(v).descricao, v.ano_modelo, c)
                }}
              >
                <option value="">{fipe.data.ok ? 'Outra versão…' : 'Escolha a versão'}</option>
                {fipe.data.candidatos.map((c) => (
                  <option key={`${c.modelo}|${c.ano}`} value={`${c.modelo}|${c.ano}`}>
                    {c.nome}
                  </option>
                ))}
              </Selecao>
            )}
          </Campo>
        </div>
      )}
      {escolhido && <PrecoDoCandidato referencia={referencia} candidato={escolhido} />}
    </div>
  )
}

function Escolher({ referencia }: { referencia: number }): React.JSX.Element {
  const [marca, setMarca] = useState<number | null>(null)
  const [modelo, setModelo] = useState<number | null>(null)
  const [ano, setAno] = useState<string | null>(null)
  const marcas = useQuery({
    queryKey: ['fipe', 'marcas', referencia],
    queryFn: () => window.esteira.fipe.marcas(referencia)
  })
  const modelos = useQuery({
    queryKey: ['fipe', 'modelos', referencia, marca],
    queryFn: () => window.esteira.fipe.modelos(referencia, marca!),
    enabled: marca !== null
  })
  const anos = useQuery({
    queryKey: ['fipe', 'anos', referencia, marca, modelo],
    queryFn: () => window.esteira.fipe.anos(referencia, marca!, modelo!),
    enabled: marca !== null && modelo !== null
  })
  const erro = marcas.error ?? modelos.error ?? anos.error

  return (
    <div className="flex flex-col gap-4">
      <div className="cartao grid max-w-[900px] grid-cols-[1fr_2fr_1fr] gap-4 p-5">
        <Campo rotulo="Marca">
          {(p) => (
            <Selecao
              {...p}
              value={marca ?? ''}
              onChange={(e) => {
                setMarca(e.target.value ? Number(e.target.value) : null)
                setModelo(null)
                setAno(null)
              }}
            >
              <option value="">{marcas.isPending ? 'Carregando…' : 'Escolha'}</option>
              {marcas.data?.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nome}
                </option>
              ))}
            </Selecao>
          )}
        </Campo>
        <Campo rotulo="Modelo">
          {(p) => (
            <Selecao
              {...p}
              disabled={marca === null}
              value={modelo ?? ''}
              onChange={(e) => {
                setModelo(e.target.value ? Number(e.target.value) : null)
                setAno(null)
              }}
            >
              <option value="">{modelos.isFetching ? 'Carregando…' : 'Escolha'}</option>
              {modelos.data?.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nome}
                </option>
              ))}
            </Selecao>
          )}
        </Campo>
        <Campo rotulo="Ano">
          {(p) => (
            <Selecao
              {...p}
              disabled={modelo === null}
              value={ano ?? ''}
              onChange={(e) => setAno(e.target.value || null)}
            >
              <option value="">{anos.isFetching ? 'Carregando…' : 'Escolha'}</option>
              {anos.data?.map((a) => (
                <option key={a.codigo} value={a.codigo}>
                  {a.nome}
                </option>
              ))}
            </Selecao>
          )}
        </Campo>
      </div>
      {erro && <Mensagem tom="erro">{mensagemErro(erro)}</Mensagem>}
      {marca !== null && modelo !== null && ano && (
        <PrecoDoCandidato referencia={referencia} candidato={{ marca, modelo, ano, nome: '' }} />
      )}
    </div>
  )
}

export function Fipe(): React.JSX.Element {
  const meses = useQuery({
    queryKey: ['fipe', 'meses'],
    queryFn: () => window.esteira.fipe.meses(),
    staleTime: 60 * 60_000
  })
  const [referencia, setReferencia] = useState<number | null>(null)
  const [modo, setModo] = useState<'placa' | 'escolher'>('placa')
  const ref = referencia ?? meses.data?.[0]?.codigo ?? null

  return (
    <Pagina
      titulo="Consulta FIPE"
      descricao="Preço oficial em qualquer mês, comparado com o mês anterior."
    >
      <div className="mb-6 flex flex-wrap items-end gap-6">
        <div
          role="tablist"
          aria-label="Como consultar"
          className="inline-flex rounded-full bg-superficie p-1 ring-1 ring-linha"
        >
          {(
            [
              ['placa', 'Pela placa'],
              ['escolher', 'Escolher o carro']
            ] as const
          ).map(([chave, rotulo]) => (
            <button
              key={chave}
              role="tab"
              aria-selected={modo === chave}
              onClick={() => setModo(chave)}
              className={cn(
                'h-8 rounded-full px-4 text-[13px] font-medium text-suave transition-colors hover:text-vw',
                modo === chave && 'bg-vw text-white hover:text-white'
              )}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <div className="w-[220px]">
          <Campo rotulo="Mês de referência" ajuda="Comparado com o mês anterior a ele.">
            {(p) => (
              <Selecao
                {...p}
                value={ref ?? ''}
                onChange={(e) => setReferencia(Number(e.target.value))}
              >
                {meses.data?.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {nomeMesFipe(m.mes)}
                  </option>
                ))}
              </Selecao>
            )}
          </Campo>
        </div>
      </div>
      {meses.isPending && <p className="text-suave">Conectando à FIPE…</p>}
      {meses.isError && <Mensagem tom="erro">{mensagemErro(meses.error)}</Mensagem>}
      {ref !== null &&
        (modo === 'placa' ? <PorPlaca referencia={ref} /> : <Escolher referencia={ref} />)}
    </Pagina>
  )
}
