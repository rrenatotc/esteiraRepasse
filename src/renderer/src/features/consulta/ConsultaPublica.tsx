import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { formatarDocumento } from '@shared/documento'
import { comQuem, INFO_ETAPA, ROTULO_DOCUMENTO_VEICULO, rotuloEtapa } from '@shared/documentos'
import { placaValida } from '@shared/placa'
import { useAuth } from '@renderer/app/auth'
import { AvisoSemRede } from '@renderer/app/Layout'
import logo from '@renderer/assets/logo-carburgo.png'
import { Emblema } from '@renderer/components/Emblema'
import { Placa, PlacaInput } from '@renderer/components/Placa'
import { ROTULO_STATUS, Status, COR_TRILHO } from '@renderer/components/Status'
import { Button, botao, Girando } from '@renderer/components/ui/button'
import { cn } from '@renderer/lib/utils'
import { consultarPlaca, consultarPlacaInterna, type ResultadoConsulta } from './api'

const data = (iso: string | null): string => (iso ? format(parseISO(iso), 'dd/MM/yyyy') : '—')
const dataHora = (iso: string): string =>
  format(parseISO(iso), "dd/MM 'às' HH:mm", { locale: ptBR })

const SOMBRA = 'shadow-[0_1px_2px_rgba(0,30,80,0.04),0_12px_40px_-20px_rgba(0,30,80,0.18)]'

function Rotulo({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="text-[11px] font-semibold tracking-wider text-suave uppercase">{children}</p>
}

function Resultado({ r }: { r: ResultadoConsulta }): React.JSX.Element {
  const linha = [...r.linha_do_tempo].reverse()
  return (
    <section
      aria-live="polite"
      className={cn('animate-surgir w-full rounded-3xl border border-linha bg-white p-8', SOMBRA)}
    >
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <Rotulo>Veículo</Rotulo>
          <h2 className="mt-1 text-[24px] leading-tight font-semibold tracking-tight text-vw">
            {r.marca} {r.modelo}
          </h2>
          <p className="mt-1 text-suave">
            Loja da proposta: {r.loja.codigo} {r.loja.nome}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Placa placa={r.placa} />
          <span className="inline-flex h-7 items-center rounded-full bg-nevoa px-3">
            <Status status={r.status} className="text-[13px]" />
          </span>
        </div>
      </div>

      {r.comprador && (
        <div className="mt-6 rounded-2xl bg-nevoa px-5 py-4">
          <Rotulo>Comprador</Rotulo>
          <p className="mt-0.5 font-semibold text-vw">
            {r.comprador.nome_fantasia?.trim() || r.comprador.razao_social}
          </p>
          <p className="numeros text-[13px] text-suave">
            {r.comprador.nome_fantasia?.trim() ? `${r.comprador.razao_social} · ` : ''}
            {r.comprador.tipo === 'cnpj' ? 'CNPJ' : 'CPF'}{' '}
            {formatarDocumento(r.comprador.documento)}
          </p>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-linha px-5 py-3.5">
          <dt>
            <Rotulo>Proposta</Rotulo>
          </dt>
          <dd className="numeros mt-0.5 font-medium">
            {r.numero_proposta ?? '—'} · {data(r.data_emissao_proposta)}
          </dd>
        </div>
        <div className="rounded-2xl border border-linha px-5 py-3.5">
          <dt>
            <Rotulo>Nota fiscal</Rotulo>
          </dt>
          <dd className="numeros mt-0.5 font-medium">
            {r.numero_nf ?? '—'} · {data(r.data_emissao_nf)}
          </dd>
        </div>
      </dl>

      {r.etapa && (
        <div className="mt-4 rounded-2xl border border-linha px-5 py-4">
          <Rotulo>
            Documentação
            {r.documento_veiculo
              ? ` (${ROTULO_DOCUMENTO_VEICULO[r.documento_veiculo].toLowerCase()})`
              : ''}
          </Rotulo>
          <p className="mt-0.5 font-semibold text-vw">
            {rotuloEtapa(r.etapa, r.documento_veiculo ?? null)}
            {r.etapa !== 'entregue' && (
              <span className="font-normal text-suave">
                {' '}
                · com {comQuem(r.etapa, r.documento_veiculo ?? null).toLowerCase()}
                {r.etapa_desde && ` desde ${data(r.etapa_desde)}`}
              </span>
            )}
          </p>
          {r.observacao && (
            <p className="mt-3 rounded-xl bg-atencao-fundo px-3.5 py-2 text-[14px] text-atencao">
              Observação: {r.observacao}
              {r.observacao_em && <span className="numeros"> · {dataHora(r.observacao_em)}</span>}
            </p>
          )}
          {r.etapas && r.etapas.length > 1 && (
            <ol
              className="mt-3 flex flex-col gap-1 text-[13px]"
              aria-label="Etapas da documentação"
            >
              {[...r.etapas].reverse().map((e) => (
                <li key={`${e.etapa}-${e.em}`} className="flex justify-between gap-4 text-suave">
                  <span>{INFO_ETAPA[e.etapa].rotulo}</span>
                  <span className="numeros">{dataHora(e.em)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <div className="mt-7">
        <Rotulo>Andamento</Rotulo>
        <ol className="mt-4" aria-label="Linha do tempo">
          {linha.map((etapa, i) => (
            <li key={`${etapa.status}-${etapa.em}`} className="relative flex gap-4 pb-6 last:pb-0">
              {i < linha.length - 1 && (
                <span
                  aria-hidden
                  className="absolute top-7 left-[11px] h-[calc(100%-28px)] w-0.5 bg-linha"
                />
              )}
              {i === 0 ? (
                <span
                  aria-hidden
                  className="relative z-10 grid size-6 shrink-0 place-items-center rounded-full bg-white ring-2 ring-vw-acao"
                >
                  <span className={cn('size-2.5 rounded-full', COR_TRILHO[etapa.status])} />
                </span>
              ) : (
                <span
                  aria-hidden
                  className="relative z-10 grid size-6 shrink-0 place-items-center rounded-full bg-vw text-white"
                >
                  <svg viewBox="0 0 16 16" className="size-3.5" fill="none">
                    <path
                      d="M3.5 8.5l3 3 6-7"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              )}
              <span className="flex flex-1 items-baseline justify-between gap-4 pt-0.5">
                <span className={cn(i === 0 ? 'font-semibold text-vw' : 'text-tinta')}>
                  {ROTULO_STATUS[etapa.status]}
                </span>
                <span className="numeros text-[13px] text-suave">{dataHora(etapa.em)}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** RF01: tela inicial sem login. Também acessível pelo menu depois do login. */
export function ConsultaPublica({ embutida = false }: { embutida?: boolean }): React.JSX.Element {
  const { sessao } = useAuth()
  const [placa, setPlaca] = useState('')
  // Logado: consulta interna, com comprador e observação. Sem login: a pública.
  const consulta = useMutation({
    mutationFn: (p: string) => (sessao ? consultarPlacaInterna(p) : consultarPlaca(p))
  })
  const valida = placaValida(placa)

  function enviar(e: FormEvent): void {
    e.preventDefault()
    if (valida) consulta.mutate(placa)
  }

  const resposta = consulta.data
  return (
    <div className={cn('flex min-h-full flex-col', !embutida && 'bg-nevoa')}>
      {!embutida && (
        <>
          <header className="flex items-center justify-between px-8 py-5">
            <span className="flex items-center gap-3">
              <Emblema tamanho={36} />
              <span className="leading-tight">
                <span className="block font-display text-[15px] font-semibold text-vw">
                  Esteira do Repasse
                </span>
                <span className="block text-[12px] text-suave">Carburgo</span>
              </span>
            </span>
            <Link
              to={sessao ? '/app' : '/entrar'}
              className={botao({ variante: sessao ? 'primario' : 'secundario', tamanho: 'md' })}
            >
              {sessao ? 'Ir para o sistema' : 'Entrar'}
            </Link>
          </header>
          <AvisoSemRede />
        </>
      )}
      <div className="animate-surgir mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center px-6 pt-[9vh] pb-12">
        {!embutida && (
          <img
            src={logo}
            alt="Carburgo"
            className="mb-6 h-24 w-auto select-none"
            draggable={false}
          />
        )}
        <h1 className="text-center text-[30px] leading-tight font-semibold tracking-tight text-vw">
          Consulte o andamento da venda
        </h1>
        <p className="mt-2 mb-9 text-center text-[15px] text-suave">
          Digite a placa do veículo, no padrão antigo ou Mercosul.
        </p>
        <form
          onSubmit={enviar}
          className={cn(
            'mb-10 flex flex-col items-center gap-5 rounded-3xl border border-linha bg-white px-10 py-8',
            SOMBRA
          )}
        >
          <PlacaInput
            value={placa}
            onValueChange={setPlaca}
            aria-label="Placa do veículo"
            autoFocus
          />
          <Button
            type="submit"
            tamanho="lg"
            className="w-[340px]"
            disabled={!valida || consulta.isPending}
          >
            {consulta.isPending && <Girando />}
            {consulta.isPending ? 'Consultando…' : 'Consultar'}
          </Button>
        </form>

        {resposta?.tipo === 'encontrada' && <Resultado r={resposta.resultado} />}
        {resposta?.tipo === 'nao-encontrada' && (
          <p
            className="rounded-2xl border border-linha bg-white px-5 py-3 text-suave"
            aria-live="polite"
          >
            Nenhuma venda encontrada para esta placa.
          </p>
        )}
        {resposta?.tipo === 'limite' && (
          <p className="rounded-2xl bg-atencao-fundo px-5 py-3 text-atencao" aria-live="polite">
            Muitas consultas seguidas. Aguarde um minuto e tente de novo.
          </p>
        )}
        {resposta?.tipo === 'erro' && (
          <p className="rounded-2xl bg-erro-fundo px-5 py-3 text-erro" aria-live="polite">
            {resposta.mensagem}
          </p>
        )}
      </div>
    </div>
  )
}
