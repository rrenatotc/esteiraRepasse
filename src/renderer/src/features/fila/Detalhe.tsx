// Painel de detalhe da demanda: dados com botão de copiar (RF12), ações do
// status atual (RF07–RF11) e histórico (RN07).
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult
} from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { formatarDocumento } from '@shared/documento'
import { formatarBRL } from '@shared/moeda'
import { CODIGO_DEMANDA, type StatusDemanda } from '@shared/tipos'
import { formatarWhatsapp } from '@shared/whatsapp'
import { useAuth } from '@renderer/app/auth'
import { Placa } from '@renderer/components/Placa'
import { ROTULO_STATUS, Status } from '@renderer/components/Status'
import { Button } from '@renderer/components/ui/button'
import { Campo, Input } from '@renderer/components/ui/campo'
import { AreaTexto, Mensagem } from '@renderer/features/vendas/componentes'
import { useOnline } from '@renderer/hooks/useOnline'
import { mensagemErro } from '@renderer/lib/erros'
import { cn } from '@renderer/lib/utils'
import {
  avisosDaDemanda,
  conversaDoLojista,
  reenviarAviso,
  ROTULO_ENVIO
} from '@renderer/features/whatsapp/api'
import { PastaDoCarro } from '@renderer/features/documentos/PastaDoCarro'
import { listarEventos, snapshot, type DemandaFila } from './api'
import { SeloPrazo } from './Prazo'
import { estaParado, tempoParado, useAgora } from './tempo'

export type Acao = 'proposta' | 'faturar' | 'devolver' | 'cancelar'

export interface PedidoAvanco {
  id: string
  para: StatusDemanda
  dados?: Record<string, string>
  comentario?: string
}

export type MutacaoAvanco = UseMutationResult<unknown, Error, PedidoAvanco>

const dataBr = (iso: string | null): string => (iso ? format(parseISO(iso), 'dd/MM/yyyy') : '—')
const hoje = (): string => format(new Date(), 'yyyy-MM-dd')

function Copiar({ valor, rotulo }: { valor: string; rotulo: string }): React.JSX.Element {
  const [copiado, setCopiado] = useState(false)
  useEffect(() => {
    if (!copiado) return
    const t = setTimeout(() => setCopiado(false), 1500)
    return () => clearTimeout(t)
  }, [copiado])
  return (
    <button
      type="button"
      aria-label={copiado ? `${rotulo} copiado` : `Copiar ${rotulo}`}
      title={copiado ? 'Copiado' : `Copiar ${rotulo}`}
      onClick={() => void navigator.clipboard.writeText(valor).then(() => setCopiado(true))}
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full text-suave transition-colors hover:bg-nevoa hover:text-vw-acao focus-visible:outline-2 focus-visible:outline-vw-acao',
        copiado && 'bg-ok-fundo text-ok hover:bg-ok-fundo hover:text-ok'
      )}
    >
      {copiado ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
    </button>
  )
}

function Dado({
  rotulo,
  children,
  copiar
}: {
  rotulo: string
  children: ReactNode
  copiar?: string
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-[110px_1fr_28px] items-center gap-2 border-b border-linha/70 py-2 last:border-b-0">
      <dt className="text-[12px] font-medium text-suave">{rotulo}</dt>
      <dd className="min-w-0 truncate text-[14px] text-vw">{children}</dd>
      {copiar ? <Copiar valor={copiar} rotulo={rotulo.toLowerCase()} /> : <span />}
    </div>
  )
}

function FormularioAcao({
  acao,
  demanda,
  avancar,
  onFechar
}: {
  acao: Acao
  demanda: DemandaFila
  avancar: MutacaoAvanco
  onFechar: () => void
}): React.JSX.Element {
  const online = useOnline()
  const [numero, setNumero] = useState('')
  const [data, setData] = useState(hoje())
  const [motivo, setMotivo] = useState('')
  const primeiro = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  useEffect(() => {
    primeiro.current?.focus()
  }, [acao])

  const config = {
    proposta: {
      titulo: 'Registrar proposta',
      para: 'proposta_emitida',
      campo: 'proposta',
      botao: 'Registrar proposta'
    },
    faturar: { titulo: 'Faturar', para: 'faturada', campo: 'NF', botao: 'Faturar' },
    devolver: {
      titulo: 'Devolver ao vendedor',
      para: 'pendente',
      campo: null,
      botao: 'Devolver ao vendedor'
    },
    cancelar: { titulo: 'Cancelar venda', para: 'cancelada', campo: null, botao: 'Cancelar venda' }
  }[acao] as { titulo: string; para: StatusDemanda; campo: string | null; botao: string }

  const comNumero = acao === 'proposta' || acao === 'faturar'
  // "." ou texto sem número travava a nota de verdade quando o PDF chegava.
  const semDigito = comNumero && numero.trim() !== '' && !/\d/.test(numero)
  const valido = comNumero
    ? numero.trim() !== '' && !semDigito && data !== ''
    : motivo.trim() !== ''

  function enviar(e: FormEvent): void {
    e.preventDefault()
    if (!valido) return
    const dados: Record<string, string> =
      acao === 'proposta'
        ? { numero_proposta: numero.trim(), data_emissao_proposta: data }
        : acao === 'faturar'
          ? { numero_nf: numero.trim(), data_emissao_nf: data }
          : {}
    avancar.mutate(
      {
        id: demanda.id,
        para: config.para,
        dados,
        comentario: comNumero ? undefined : motivo.trim()
      },
      { onSuccess: onFechar }
    )
  }

  return (
    <form
      onSubmit={enviar}
      onKeyDown={(e) => e.key === 'Escape' && onFechar()}
      className="animate-surgir flex flex-col gap-3 rounded-2xl border border-vw-acao/20 bg-superficie-selecionada/60 p-4"
    >
      <p className="font-semibold text-vw">{config.titulo}</p>
      {comNumero ? (
        <div className="grid grid-cols-[1fr_150px] gap-3">
          <Campo rotulo={`Número da ${config.campo}`}>
            {(p) => (
              <Input
                {...p}
                ref={primeiro}
                className="numeros"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
              />
            )}
          </Campo>
          <Campo rotulo="Data de emissão">
            {(p) => (
              <Input
                {...p}
                type="date"
                max={hoje()}
                className="numeros"
                value={data}
                onChange={(e) => setData(e.target.value)}
              />
            )}
          </Campo>
        </div>
      ) : (
        <Campo
          rotulo={
            acao === 'devolver' ? 'O que o vendedor precisa corrigir?' : 'Motivo do cancelamento'
          }
        >
          {(p) => (
            <AreaTexto
              {...p}
              ref={primeiro}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={1000}
            />
          )}
        </Campo>
      )}
      {semDigito && (
        <Mensagem tom="erro">
          Digite o número da {config.campo}. Se ainda não tem, espere o PDF: ele fatura sozinho
          ao chegar na _Entrada.
        </Mensagem>
      )}
      {avancar.isError && <Mensagem tom="erro">{mensagemErro(avancar.error)}</Mensagem>}
      <div className="flex justify-end gap-2">
        <Button variante="fantasma" tamanho="sm" onClick={onFechar}>
          Voltar
        </Button>
        <Button
          type="submit"
          tamanho="sm"
          variante={acao === 'cancelar' ? 'perigo' : 'primario'}
          disabled={!valido || avancar.isPending || !online}
        >
          {avancar.isPending ? 'Salvando…' : config.botao}
        </Button>
      </div>
    </form>
  )
}

const COR_ENVIO: Record<string, string> = {
  falhou: 'text-erro',
  sem_telefone: 'text-alerta-parado',
  lida: 'text-status-faturada',
  entregue: 'text-status-faturada'
}

/** Aviso de prazo pelo WhatsApp: estado do último envio, reenviar e abrir a conversa. */
function AvisoWhatsapp({
  demanda,
  podeReenviar
}: {
  demanda: DemandaFila
  podeReenviar: boolean
}): React.JSX.Element | null {
  const { perfil } = useAuth()
  const navegar = useNavigate()
  const queryClient = useQueryClient()
  const online = useOnline()
  const avisos = useQuery({
    queryKey: ['whatsapp', 'avisos', demanda.id],
    queryFn: () => avisosDaDemanda(demanda.id),
    enabled: !!demanda.data_emissao_proposta,
    refetchInterval: 15_000
  })
  const reenviar = useMutation({
    mutationFn: () => reenviarAviso(demanda.id),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['whatsapp', 'avisos', demanda.id] })
  })
  const abrir = useMutation({
    mutationFn: () => conversaDoLojista(demanda.lojista_id),
    onSuccess: (id) => navegar(`/app/whatsapp/${id}`)
  })
  if (!demanda.data_emissao_proposta) return null
  const ultimo = avisos.data?.[0]
  const veConversas = perfil?.papel === 'repasse' || perfil?.papel === 'gestor'

  return (
    <section
      aria-label="Aviso pelo WhatsApp"
      className="mt-4 flex flex-col gap-2 rounded-2xl bg-nevoa p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-vw">Aviso de prazo no WhatsApp</p>
        {ultimo && (
          <span className={cn('text-[12px] font-semibold', COR_ENVIO[ultimo.status] ?? 'text-grafite')}>
            {ROTULO_ENVIO[ultimo.status] ?? ultimo.status}
            {ultimo.enviada_em && ultimo.status !== 'pendente' && (
              <span className="numeros text-grafite">
                {' '}
                · {format(parseISO(ultimo.enviada_em), 'dd/MM HH:mm')}
              </span>
            )}
          </span>
        )}
      </div>
      {avisos.isError && <Mensagem tom="erro">{mensagemErro(avisos.error)}</Mensagem>}
      {avisos.data?.length === 0 && (
        <p className="text-[13px] text-grafite">Nenhum aviso registrado para esta demanda.</p>
      )}
      {ultimo?.status === 'falhou' && ultimo.erro && (
        <p className="text-[13px] text-erro">{ultimo.erro}</p>
      )}
      {ultimo?.status === 'sem_telefone' && (
        <p className="text-[13px] text-alerta-parado">
          Cadastre o WhatsApp do lojista em Lojistas e reenvie.
        </p>
      )}
      {(podeReenviar || veConversas) && (
        <div className="flex flex-wrap gap-2">
          {podeReenviar && (
            <Button
              variante="secundario"
              tamanho="sm"
              onClick={() => reenviar.mutate()}
              disabled={reenviar.isPending || !online}
            >
              {reenviar.isPending ? 'Reenviando…' : 'Reenviar aviso'}
            </Button>
          )}
          {veConversas && demanda.lojista?.whatsapp && (
            <Button
              variante="fantasma"
              tamanho="sm"
              onClick={() => abrir.mutate()}
              disabled={abrir.isPending || !online}
            >
              <MessageCircle className="size-3.5" aria-hidden /> Abrir conversa
            </Button>
          )}
        </div>
      )}
      {reenviar.isError && <Mensagem tom="erro">{mensagemErro(reenviar.error)}</Mensagem>}
      {abrir.isError && <Mensagem tom="erro">{mensagemErro(abrir.error)}</Mensagem>}
    </section>
  )
}

export function Detalhe({
  demanda,
  somenteLeitura,
  acao,
  setAcao,
  avancar
}: {
  demanda: DemandaFila
  somenteLeitura: boolean
  acao: Acao | null
  setAcao: (a: Acao | null) => void
  avancar: MutacaoAvanco
}): React.JSX.Element {
  const agora = useAgora()
  const online = useOnline()
  const eventos = useQuery({
    queryKey: ['fila', 'eventos', demanda.id, demanda.status],
    queryFn: () => listarEventos(demanda.id)
  })
  const v = snapshot(demanda)
  const veiculo = [v.marca, v.modelo].filter(Boolean).join(' ')
  const anos =
    v.ano_fabricacao || v.ano_modelo ? `${v.ano_fabricacao ?? '—'}/${v.ano_modelo ?? '—'}` : null
  const valor = formatarBRL(demanda.valor_venda)
  const loja = demanda.loja ? `${demanda.loja.codigo} ${demanda.loja.nome}` : '—'
  const parado = estaParado(demanda.status_desde, agora)
  const s = demanda.status
  const imediato = (para: StatusDemanda): void => avancar.mutate({ id: demanda.id, para })

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-linha px-5 pt-5 pb-4">
        <div className="flex items-center justify-between gap-3">
          <span className="numeros font-display text-[20px] font-semibold tracking-tight text-vw">
            {CODIGO_DEMANDA(demanda.codigo)}
          </span>
          <Status key={s} status={s} className="animate-surgir" />
        </div>
        <p
          className={cn(
            'mt-1 flex items-center gap-1.5 text-[13px]',
            parado ? 'font-medium text-alerta-parado' : 'text-suave'
          )}
        >
          {ROTULO_STATUS[s]} {tempoParado(demanda.status_desde, agora)}
          {parado && ' · acima de 24 h úteis'}
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-nevoa p-3">
          <Placa
            placa={demanda.placa}
            className="w-[104px] [&>span:last-child]:text-[18px] [&>span:last-child]:leading-6"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-vw">{veiculo}</p>
            <p className="numeros truncate text-[13px] text-suave">
              {[anos, v.cor, v.km != null ? `${v.km.toLocaleString('pt-BR')} km` : null]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <Copiar valor={demanda.placa} rotulo="placa" />
        </div>
        {v.origem === 'manual' && (
          <div className="mb-3">
            <Mensagem tom="alerta">
              Veículo cadastrado à mão pelo vendedor. Confira os dados no Bravos.
            </Mensagem>
          </div>
        )}

        <dl className="rounded-2xl border border-linha px-4 py-1">
          <Dado rotulo="Razão social" copiar={demanda.lojista?.razao_social}>
            {demanda.lojista?.razao_social ?? '—'}
          </Dado>
          <Dado
            rotulo={demanda.lojista?.tipo === 'cpf' ? 'CPF' : 'CNPJ'}
            copiar={demanda.lojista?.documento}
          >
            <span className="numeros">
              {demanda.lojista ? formatarDocumento(demanda.lojista.documento) : '—'}
            </span>
          </Dado>
          <Dado rotulo="Valor" copiar={valor.replace(/^R\$\s/, '')}>
            <span className="numeros text-[16px] font-semibold text-vw">{valor}</span>
          </Dado>
          <Dado rotulo="Loja" copiar={demanda.loja?.codigo}>
            {loja}
          </Dado>
          <Dado rotulo="Vendedor">{demanda.vendedor?.nome ?? '—'}</Dado>
          <Dado rotulo="Responsável">{demanda.responsavel?.nome ?? '—'}</Dado>
          {demanda.numero_proposta && (
            <Dado rotulo="Proposta" copiar={demanda.numero_proposta}>
              <span className="numeros">
                {demanda.numero_proposta} · {dataBr(demanda.data_emissao_proposta)}
              </span>
            </Dado>
          )}
          {demanda.data_liberacao && (
            <Dado rotulo="Liberação">
              <span className="flex items-baseline gap-2">
                <span className="numeros">{dataBr(demanda.data_liberacao)}</span>
                <SeloPrazo dataLiberacao={demanda.data_liberacao} status={s} agora={agora} />
              </span>
            </Dado>
          )}
          {demanda.lojista?.whatsapp && (
            <Dado rotulo="WhatsApp" copiar={formatarWhatsapp(demanda.lojista.whatsapp)}>
              <span className="numeros">{formatarWhatsapp(demanda.lojista.whatsapp)}</span>
            </Dado>
          )}
          {demanda.numero_nf && (
            <Dado rotulo="NF" copiar={demanda.numero_nf}>
              <span className="numeros">
                {demanda.numero_nf} · {dataBr(demanda.data_emissao_nf)}
              </span>
            </Dado>
          )}
        </dl>

        <AvisoWhatsapp demanda={demanda} podeReenviar={!somenteLeitura} />
        {s !== 'cancelada' && (
          <PastaDoCarro
            demandaId={demanda.id}
            chave={`${s}:${demanda.etapa_documento}:${demanda.documento_veiculo}`}
            podeEditar={!somenteLeitura}
          />
        )}

        {s === 'faturada' && demanda.etapa_documento === 'finalizado' && (
          <div className="mt-3">
            <Mensagem tom="info">✓ Documento pronto: pode avisar o lojista.</Mensagem>
          </div>
        )}
        {demanda.observacao_documento && (
          <div className="mt-3">
            <Mensagem tom="alerta">
              Observação do processo
              {demanda.observacao_em &&
                ` (${format(parseISO(demanda.observacao_em), "dd/MM 'às' HH:mm")})`}
              : {demanda.observacao_documento}
            </Mensagem>
          </div>
        )}
        {demanda.observacao && (
          <div className="mt-3">
            <p className="text-[12px] font-medium text-suave">Observação do vendedor</p>
            <p className="mt-1 rounded-xl bg-nevoa px-3 py-2 whitespace-pre-wrap text-vw">{demanda.observacao}</p>
          </div>
        )}
        {s === 'pendente' && demanda.motivo_ultimo && (
          <div className="mt-3">
            <Mensagem tom="alerta">
              Aguardando o vendedor corrigir: {demanda.motivo_ultimo}
            </Mensagem>
          </div>
        )}
        {s === 'cancelada' && demanda.motivo_ultimo && (
          <p className="mt-3 text-[13px] text-grafite">
            Motivo do cancelamento: {demanda.motivo_ultimo}
          </p>
        )}

        {!somenteLeitura && !['concluida', 'cancelada'].includes(s) && (
          <section aria-label="Ações" className="mt-5 flex flex-col gap-3 border-t border-linha pt-4">
            {acao ? (
              <FormularioAcao
                key={acao}
                acao={acao}
                demanda={demanda}
                avancar={avancar}
                onFechar={() => setAcao(null)}
              />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {s === 'nova' && (
                    <Button
                      onClick={() => imediato('em_proposta')}
                      disabled={avancar.isPending || !online}
                    >
                      Assumir
                    </Button>
                  )}
                  {s === 'em_proposta' && (
                    <Button onClick={() => setAcao('proposta')}>Registrar proposta</Button>
                  )}
                  {s === 'proposta_emitida' && (
                    <Button onClick={() => setAcao('faturar')}>Faturar</Button>
                  )}
                  {s === 'faturada' && (
                    <p className="text-[13px] text-grafite">
                      A conclusão é feita em Documentos, na aba Finalizados.
                    </p>
                  )}
                  {['nova', 'em_proposta', 'proposta_emitida'].includes(s) && (
                    <Button variante="secundario" onClick={() => setAcao('devolver')}>
                      Devolver ao vendedor
                    </Button>
                  )}
                  {s !== 'faturada' && (
                    <Button variante="perigo" onClick={() => setAcao('cancelar')}>
                      Cancelar
                    </Button>
                  )}
                </div>
                {avancar.isError && <Mensagem tom="erro">{mensagemErro(avancar.error)}</Mensagem>}
              </>
            )}
          </section>
        )}

        <section aria-label="Histórico" className="mt-6">
          <h3 className="mb-3 text-[11px] font-semibold tracking-[0.08em] text-suave uppercase">Histórico</h3>
          <ol className="relative ml-1.5 flex flex-col gap-3 border-l-2 border-linha pl-4">
            {eventos.data?.map((e) => (
              <li key={e.id} className="relative text-[13px] text-vw">
                <span aria-hidden className="absolute top-1.5 -left-[22px] size-2.5 rounded-full border-2 border-white bg-vw-acao" />
                <div className="flex justify-between gap-3">
                  <span>
                    {e.de_status ? `${ROTULO_STATUS[e.de_status]} → ` : ''}
                    <span className="font-medium">{ROTULO_STATUS[e.para_status]}</span>
                  </span>
                  <span className="numeros shrink-0 text-grafite">
                    {format(parseISO(e.created_at), "dd/MM 'às' HH:mm", { locale: ptBR })}
                  </span>
                </div>
                <span className="text-suave">{e.autor?.nome ?? '—'}</span>
                {e.comentario && (
                  <p className="mt-1 rounded-lg bg-nevoa px-2.5 py-1.5 whitespace-pre-wrap text-tinta">“{e.comentario}”</p>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
