// Bloco do detalhe da demanda: o que já tem e o que falta na pasta do carro,
// tipo de documento (digital ou DUT verde), etapa pós-nota e geração do
// acordo ou requerimento.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Check, FolderOpen, Minus, Paperclip } from 'lucide-react'
import { useState } from 'react'
import {
  acaoPara,
  comQuem,
  etapaAnterior,
  INFO_ETAPA,
  proximaEtapa,
  rotuloEtapa,
  ROTULO_DOCUMENTO,
  type BasePasta,
  type DocumentoVeiculo,
  type EtapaDocumento,
  type TipoDocumento
} from '@shared/documentos'
import { Button } from '@renderer/components/ui/button'
import { Mensagem, Selecao } from '@renderer/features/vendas/componentes'
import { useOnline } from '@renderer/hooks/useOnline'
import { mensagemErro } from '@renderer/lib/erros'
import { cn } from '@renderer/lib/utils'
import {
  anexarDocumento,
  atualizarLojista,
  avancarEtapa,
  buscarProcesso,
  definirDocumentoVeiculo,
  garantirPasta,
  listarDocumentos,
  listarEtapas,
  type Documento,
  type Processo
} from './api'
import { GerarDocumento } from './GerarDocumento'
import { CHAVES_DOCUMENTOS } from './useDocumentosRepasse'

interface Item {
  tipo: TipoDocumento
  /** Encontrado nas pastas antigas da rede (fora da pasta do carro). */
  naRede?: { base: BasePasta; caminho: string } | null
}

function Linha({
  item,
  documentos,
  podeEditar,
  onAbrir,
  onAnexar,
  ocupado
}: {
  item: Item
  documentos: Documento[]
  podeEditar: boolean
  onAbrir: (base: BasePasta, caminho: string) => void
  onAnexar: (tipo: TipoDocumento) => void
  ocupado: boolean
}): React.JSX.Element {
  const registrados = documentos.filter((d) => d.tipo === item.tipo)
  const ultimo = registrados[registrados.length - 1]
  const tem = registrados.length > 0 || !!item.naRede
  const arquivo = ultimo?.arquivo
    ? { base: 'repasse' as const, caminho: ultimo.arquivo }
    : (item.naRede ?? null)
  return (
    <li className="flex items-center gap-2 py-1.5 text-[13px] text-vw">
      {tem ? (
        <Check className="size-3.5 shrink-0 text-status-faturada" aria-hidden />
      ) : (
        <Minus className="size-3.5 shrink-0 text-grafite" aria-hidden />
      )}
      <span className={cn('min-w-0 flex-1 truncate', !tem && 'text-grafite')}>
        {ROTULO_DOCUMENTO[item.tipo]}
        {ultimo?.numero && <span className="numeros"> {ultimo.numero}</span>}
        {registrados.length > 1 && (
          <span className="text-grafite"> · {registrados.length} arquivos</span>
        )}
        {!ultimo && item.naRede && <span className="text-grafite"> · localizada na rede</span>}
        <span className="sr-only">{tem ? ': tem' : ': falta'}</span>
      </span>
      {!tem && <span className="text-grafite">falta</span>}
      {arquivo && podeEditar && (
        <button
          className="font-semibold text-vw-acao hover:underline"
          onClick={() => onAbrir(arquivo.base, arquivo.caminho)}
        >
          Abrir
        </button>
      )}
      {podeEditar && (
        <button
          className="flex size-7 items-center justify-center rounded-full text-suave transition-colors hover:bg-white hover:text-vw-acao disabled:opacity-50"
          onClick={() => onAnexar(item.tipo)}
          disabled={ocupado}
          title={`Anexar ${ROTULO_DOCUMENTO[item.tipo].toLowerCase()}`}
        >
          <Paperclip className="size-3.5" aria-hidden />
          <span className="sr-only">Anexar {ROTULO_DOCUMENTO[item.tipo].toLowerCase()}</span>
        </button>
      )}
    </li>
  )
}

/** Liga o lojista à pasta dele em "documentos lojistas" (uma vez). */
function PastaLojista({ processo }: { processo: Processo }): React.JSX.Element | null {
  const queryClient = useQueryClient()
  const lojista = processo.lojista
  const info = useQuery({
    queryKey: ['documentos', 'pasta-lojista', lojista?.id, lojista?.pasta_documentos],
    enabled: !!lojista,
    staleTime: 60_000,
    queryFn: () =>
      window.esteira.documentos.pastaLojista({
        nomes: [lojista!.razao_social, lojista!.nome_fantasia ?? ''].filter(Boolean),
        pasta: lojista!.pasta_documentos
      })
  })
  const ligar = useMutation({
    mutationFn: (pasta: string) => atualizarLojista(lojista!.id, { pasta_documentos: pasta }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['documentos'] })
  })
  if (!lojista || lojista.pasta_documentos || !info.data?.sugestoes.length) return null
  return (
    <div className="mt-1 flex items-center gap-2 text-[13px]">
      <span className="shrink-0 text-grafite">Pasta do lojista na rede:</span>
      <Selecao
        aria-label="Pasta do lojista na rede"
        className="h-9"
        value=""
        disabled={ligar.isPending}
        onChange={(e) => e.target.value && ligar.mutate(e.target.value)}
      >
        <option value="">Escolher…</option>
        {info.data.sugestoes.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </Selecao>
    </div>
  )
}

export function PastaDoCarro({
  demandaId,
  chave,
  podeEditar
}: {
  demandaId: string
  chave: string
  podeEditar: boolean
}): React.JSX.Element | null {
  const queryClient = useQueryClient()
  const online = useOnline()
  const [gerando, setGerando] = useState(false)
  const [voltando, setVoltando] = useState(false)
  const [motivo, setMotivo] = useState('')

  const processo = useQuery({
    queryKey: ['documentos', 'processo', demandaId, chave],
    queryFn: () => buscarProcesso(demandaId)
  })
  const documentos = useQuery({
    queryKey: ['documentos', 'lista', demandaId, chave],
    queryFn: () => listarDocumentos(demandaId)
  })
  const etapas = useQuery({
    queryKey: ['documentos', 'etapas', demandaId, chave],
    queryFn: () => listarEtapas(demandaId)
  })
  const status = useQuery({
    queryKey: CHAVES_DOCUMENTOS.status,
    queryFn: () => window.esteira.documentos.status(),
    enabled: podeEditar,
    staleTime: 60_000
  })
  const p = processo.data
  const rede = podeEditar && !!status.data

  const procuracoes = useQuery({
    queryKey: ['documentos', 'procuracoes', p?.placa],
    queryFn: () => window.esteira.documentos.procuracoes(p!.placa),
    enabled: rede && !!p,
    staleTime: 5 * 60_000
  })
  const pastaLojista = useQuery({
    queryKey: ['documentos', 'pasta-lojista', p?.lojista?.id, p?.lojista?.pasta_documentos],
    enabled: rede && !!p?.lojista?.pasta_documentos,
    staleTime: 60_000,
    queryFn: () =>
      window.esteira.documentos.pastaLojista({ nomes: [], pasta: p!.lojista!.pasta_documentos })
  })

  const atualizar = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['documentos'] })
    void queryClient.invalidateQueries({ queryKey: ['fila'] })
  }
  const abrir = useMutation({
    mutationFn: (alvo: { base: BasePasta; caminho: string; criar?: boolean }) =>
      window.esteira.documentos.abrir(alvo)
  })
  const abrirPasta = useMutation({
    mutationFn: async () =>
      window.esteira.documentos.abrir({
        base: 'repasse',
        caminho: await garantirPasta(p!),
        criar: true
      }),
    onSuccess: atualizar
  })
  const anexar = useMutation({
    mutationFn: (tipo: TipoDocumento) => anexarDocumento(p!, tipo),
    onSuccess: atualizar
  })
  const definirTipo = useMutation({
    mutationFn: (tipo: DocumentoVeiculo) => definirDocumentoVeiculo(demandaId, tipo),
    onSuccess: atualizar
  })
  const avancar = useMutation({
    mutationFn: async (pedido: { para: EtapaDocumento; comentario?: string; tipo?: DocumentoVeiculo }) => {
      if (pedido.tipo) await definirDocumentoVeiculo(demandaId, pedido.tipo)
      return avancarEtapa(demandaId, pedido.para, pedido.comentario)
    },
    onSuccess: () => {
      setVoltando(false)
      setMotivo('')
      atualizar()
    }
  })

  if (!p)
    return processo.isError ? <Mensagem tom="erro">{mensagemErro(processo.error)}</Mensagem> : null

  const tipo = p.documento_veiculo
  const etapa = p.etapa_documento
  const proxima = proximaEtapa(tipo, etapa)
  const anterior = etapaAnterior(tipo, etapa)
  const contrato = pastaLojista.data?.contratoSocial
  const itens: Item[] = [
    { tipo: 'proposta' },
    { tipo: 'comprovante' },
    { tipo: 'nota_fiscal' },
    {
      tipo: 'procuracao_cliente',
      naRede: procuracoes.data?.[0] ? { base: 'procuracoes', caminho: procuracoes.data[0] } : null
    },
    {
      tipo: 'contrato_social',
      naRede:
        contrato && p.lojista?.pasta_documentos
          ? { base: 'lojistas', caminho: `${p.lojista.pasta_documentos}/${contrato}` }
          : null
    },
    { tipo: 'acordo' as const },
    { tipo: 'acordo_assinado' as const },
    { tipo: 'atpv' as const },
    { tipo: 'atpv_assinada' as const }
  ]
  const semRede = podeEditar && status.data && !status.data.acessivel
  const erro = abrir.error ?? abrirPasta.error ?? anexar.error ?? definirTipo.error ?? avancar.error
  const chaveGerar = 'acordo' as const
  const podeGerar = podeEditar && ['faturada', 'concluida'].includes(p.status)

  return (
    <section
      aria-label="Pasta do carro"
      className="mt-4 flex flex-col gap-2 rounded-2xl bg-nevoa p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-vw">Pasta do carro</p>
        {podeEditar && (
          <Button
            variante="fantasma"
            tamanho="sm"
            onClick={() => abrirPasta.mutate()}
            disabled={abrirPasta.isPending || !!semRede}
          >
            <FolderOpen className="size-3.5" aria-hidden /> Abrir pasta
          </Button>
        )}
      </div>
      {semRede && (
        <Mensagem tom="alerta">
          A pasta do Repasse ({status.data?.repasse}) não está acessível neste computador.
        </Mensagem>
      )}

      <ul>
        {itens.map((item) => (
          <Linha
            key={item.tipo}
            item={item}
            documentos={documentos.data ?? []}
            podeEditar={podeEditar}
            onAbrir={(base, caminho) => abrir.mutate({ base, caminho })}
            onAnexar={(t) => anexar.mutate(t)}
            ocupado={anexar.isPending || !!semRede}
          />
        ))}
      </ul>
      {rede && <PastaLojista processo={p} />}


      {etapa && (
        <div className="flex flex-col gap-2 border-t border-linha pt-2">
          <p className="text-[13px]">
            <span className="text-grafite">Etapa: </span>
            <span className="font-semibold text-vw">{rotuloEtapa(etapa, tipo)}</span>
            {etapa !== 'entregue' && (
              <span className="text-grafite"> · com {comQuem(etapa, tipo).toLowerCase()}</span>
            )}
            {p.etapa_desde && (
              <span className="numeros text-grafite">
                {' '}
                · desde {format(parseISO(p.etapa_desde), 'dd/MM')}
              </span>
            )}
          </p>
          {p.observacao_documento && (
            <p className="rounded-lg bg-atencao-fundo px-2.5 py-1.5 text-[13px] font-medium text-atencao">
              Observação: {p.observacao_documento}
            </p>
          )}
          {podeEditar && etapa !== 'entregue' && (
            <div className="flex flex-wrap gap-2">
              {podeGerar && (
                <Button
                  variante="secundario"
                  tamanho="sm"
                  onClick={() => setGerando(true)}
                  disabled={!!semRede}
                >
                  Gerar acordo
                </Button>
              )}
              {proxima &&
                (acaoPara(proxima, tipo) ? (
                  <Button
                    tamanho="sm"
                    onClick={() => avancar.mutate({ para: proxima })}
                    disabled={avancar.isPending || !online}
                  >
                    {acaoPara(proxima, tipo)}
                  </Button>
                ) : (
                  (['digital', 'dut_verde'] as const).map((t) => (
                    <Button
                      key={t}
                      tamanho="sm"
                      onClick={() => avancar.mutate({ para: proxima, tipo: t })}
                      disabled={avancar.isPending || !online}
                    >
                      {acaoPara(proxima, t)}
                    </Button>
                  ))
                ))}
              {anterior && !voltando && (
                <Button variante="fantasma" tamanho="sm" onClick={() => setVoltando(true)}>
                  Voltar etapa
                </Button>
              )}
            </div>
          )}
          {voltando && anterior && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (motivo.trim()) avancar.mutate({ para: anterior, comentario: motivo.trim() })
              }}
            >
              <input
                autoFocus
                aria-label="Motivo para voltar a etapa"
                placeholder={`Por que voltar para "${INFO_ETAPA[anterior].rotulo}"?`}
                className="h-9 min-w-0 flex-1 rounded-xl border border-linha bg-white px-3 text-[13px] text-vw outline-none transition-[border-color,box-shadow] focus:border-vw-acao focus:ring-4 focus:ring-vw-acao/15"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={300}
              />
              <Button
                type="submit"
                tamanho="sm"
                variante="secundario"
                disabled={!motivo.trim() || avancar.isPending}
              >
                Voltar
              </Button>
              <Button tamanho="sm" variante="fantasma" onClick={() => setVoltando(false)}>
                Cancelar
              </Button>
            </form>
          )}
          {etapas.data && etapas.data.length > 1 && (
            <ol className="flex flex-col gap-1 text-[12px] text-grafite">
              {etapas.data.map((e) => (
                <li key={e.id} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {e.de_etapa === e.para_etapa ? (
                      e.comentario
                    ) : (
                      <>
                        {INFO_ETAPA[e.para_etapa].rotulo}
                        {e.comentario && <span> · “{e.comentario}”</span>}
                      </>
                    )}
                  </span>
                  <span className="numeros shrink-0">
                    {format(parseISO(e.created_at), "dd/MM 'às' HH:mm", { locale: ptBR })} ·{' '}
                    {e.autor?.nome.split(' ')[0] ?? '—'}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {erro && <Mensagem tom="erro">{mensagemErro(erro)}</Mensagem>}
      {gerando && (
        <GerarDocumento processo={p} chave={chaveGerar} onFechar={() => setGerando(false)} />
      )}
    </section>
  )
}
