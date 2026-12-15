// Aba Documentos: tudo o que já foi faturado e ainda não foi concluído.
// Uma linha por carro, atrasados primeiro, com filtros por etapa, prazo,
// loja e busca. Fluxo (1.8.0): A preparar → Aguardando despachante/cartório
// → Finalizados → Concluir. O tipo do carro (digital ou DUT físico) decide
// os textos dos botões; gerar o requerimento ou o acordo já define o tipo.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { CheckCheck, ChevronRight, FileSignature, FileText, FolderOpen, MessageSquareText, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  acaoPara,
  corDoPrazo,
  FLUXO,
  INFO_ETAPA,
  prazoDaEtapa,
  proximaEtapa,
  ROTULO_DOCUMENTO,
  rotuloEtapa,
  type ArquivoLido,
  type CorPrazo,
  type DocumentoVeiculo,
  type EtapaDocumento,
  type TipoDocumento
} from '@shared/documentos'
import { placaParaMercosul, placaValida } from '@shared/placa'
import { CODIGO_DEMANDA } from '@shared/tipos'
import { useAuth } from '@renderer/app/auth'
import { ROTULO_STATUS } from '@renderer/components/Status'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/campo'
import { Mensagem, Selecao } from '@renderer/features/vendas/componentes'
import { useOnline } from '@renderer/hooks/useOnline'
import { mensagemErro } from '@renderer/lib/erros'
import { cn } from '@renderer/lib/utils'
import {
  anotarProcesso,
  avancarEtapa,
  candidatasDasPlacas,
  definirDocumentoVeiculo,
  garantirPasta,
  listarProcessos,
  processarArquivo,
  type Processo
} from './api'
import { AntesDaNf, filtrarAntesDaNf, useAntesDaNf } from './AntesDaNf'
import { GerarDocumento } from './GerarDocumento'
import { CHAVES_DOCUMENTOS } from './useDocumentosRepasse'

const ABAS = FLUXO.filter((e) => e !== 'entregue')
const ROTULO_ABA: Partial<Record<EtapaDocumento, string>> = {
  a_preparar: 'A preparar',
  aguardando: 'Aguardando despachante/cartório',
  finalizado: 'Finalizados'
}

const COR: Record<CorPrazo, { bolinha: string; texto: string; rotulo: string }> = {
  vermelho: { bolinha: 'bg-erro', texto: 'text-erro', rotulo: 'Atrasados' },
  amarelo: { bolinha: 'bg-[#e0a800]', texto: 'text-atencao', rotulo: 'Vencem amanhã' },
  verde: { bolinha: 'bg-ok', texto: 'text-ok', rotulo: 'No prazo' }
}
const ORDEM_COR: Record<CorPrazo, number> = { vermelho: 0, amarelo: 1, verde: 2 }

interface Linha {
  p: Processo
  etapa: EtapaDocumento
  dias: number
  cor: CorPrazo
  nome: string
  veiculo: string
}

function montar(p: Processo, hoje: Date): Linha | null {
  const etapa = p.etapa_documento
  if (!etapa || etapa === 'entregue') return null
  const dias = p.etapa_desde
    ? Math.max(0, differenceInCalendarDays(hoje, parseISO(p.etapa_desde)))
    : 0
  const snap = (p.veiculo_snapshot ?? {}) as { marca?: string; modelo?: string }
  return {
    p,
    etapa,
    dias,
    cor: corDoPrazo(etapa, dias),
    nome: p.lojista?.nome_fantasia?.trim() || p.lojista?.razao_social || '—',
    veiculo: [snap.marca, snap.modelo].filter(Boolean).join(' ')
  }
}

function textoPrazo(l: Linha): string {
  const restam = prazoDaEtapa(l.etapa) - l.dias
  if (restam < 0) return `${-restam} ${restam === -1 ? 'dia' : 'dias'} de atraso`
  if (restam === 0) return 'vence hoje'
  if (restam === 1) return 'vence amanhã'
  return `faltam ${restam} dias`
}

/** Avanço com o tipo do carro: o botão já diz para onde vai. */
export interface Avanco {
  para: EtapaDocumento
  tipo?: DocumentoVeiculo
}

/** Caixa flutuante da observação do processo. */
function Observacao({ l, onFechar }: { l: Linha; onFechar: () => void }): React.JSX.Element {
  const queryClient = useQueryClient()
  const [texto, setTexto] = useState(l.p.observacao_documento ?? '')
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const fora = (e: MouseEvent): void => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) onFechar()
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onFechar()
    }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [onFechar])
  const salvar = useMutation({
    mutationFn: (t: string) => anotarProcesso(l.p.id, t),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documentos'] })
      onFechar()
    }
  })
  return (
    <div
      ref={caixa}
      role="dialog"
      aria-label={`Observação do processo ${l.p.placa}`}
      className="animate-surgir absolute top-full right-0 z-20 mt-2 flex w-[360px] flex-col gap-2.5 rounded-2xl border border-linha bg-white p-4 shadow-[0_18px_40px_-16px_rgba(0,30,80,0.35)]"
    >
      <label htmlFor={`obs-${l.p.id}`} className="text-[13px] font-semibold text-vw">
        Observação · <span className="tipo-placa">{l.p.placa}</span>
      </label>
      <textarea
        id={`obs-${l.p.id}`}
        autoFocus
        rows={3}
        maxLength={500}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="O que travou o processo?"
        className="resize-none rounded-xl border border-linha bg-nevoa p-2.5 text-[13px] text-vw outline-none transition-[border-color,box-shadow] focus:border-vw-acao focus:bg-white focus:ring-4 focus:ring-vw-acao/15"
      />
      {salvar.isError && <Mensagem tom="erro">{mensagemErro(salvar.error)}</Mensagem>}
      <span className="flex justify-end gap-2">
        {l.p.observacao_documento && (
          <Button variante="fantasma" tamanho="sm" disabled={salvar.isPending} onClick={() => salvar.mutate('')}>
            Limpar
          </Button>
        )}
        <Button variante="secundario" tamanho="sm" onClick={onFechar}>
          Fechar
        </Button>
        <Button tamanho="sm" disabled={salvar.isPending || !texto.trim()} onClick={() => salvar.mutate(texto)}>
          Salvar
        </Button>
      </span>
    </div>
  )
}

/** Botão de avanço. Sem tipo definido, oferece os dois caminhos. */
function BotaoAvancar({
  l,
  ocupado,
  onAvancar
}: {
  l: Linha
  ocupado: boolean
  onAvancar: (a: Avanco) => void
}): React.JSX.Element | null {
  const proxima = proximaEtapa(null, l.etapa)
  if (!proxima) return null
  const tipo = l.p.documento_veiculo
  const rotulo = acaoPara(proxima, tipo)
  const classe = 'w-[230px] justify-between'
  if (rotulo) {
    return (
      <Button
        tamanho="sm"
        variante={proxima === 'entregue' ? 'primario' : 'secundario'}
        disabled={ocupado}
        onClick={() => onAvancar({ para: proxima })}
        className={classe}
      >
        {rotulo}
        <ChevronRight className="size-3.5" aria-hidden />
      </Button>
    )
  }
  return (
    <span className="flex w-[230px] gap-1">
      {(['digital', 'dut_verde'] as const).map((t) => (
        <Button
          key={t}
          tamanho="sm"
          variante="secundario"
          disabled={ocupado}
          className="flex-1 justify-center px-1 text-[12px]"
          title={acaoPara(proxima, t) ?? ''}
          onClick={() => onAvancar({ para: proxima, tipo: t })}
        >
          {proxima === 'aguardando'
            ? t === 'digital'
              ? 'Despachante'
              : 'Cartório'
            : t === 'digital'
              ? 'ATPV-e emitida'
              : 'DUT pronto'}
        </Button>
      ))}
    </span>
  )
}

function LinhaProcesso({
  l,
  ocupado,
  onAvancar,
  onAcordo,
  onRequerimento,
  onPasta
}: {
  l: Linha
  ocupado: boolean
  onAvancar: (a: Avanco) => void
  onAcordo: () => void
  onRequerimento: () => void
  onPasta: () => void
}): React.JSX.Element {
  const navegar = useNavigate()
  const [anotando, setAnotando] = useState(false)
  const obs = l.p.observacao_documento
  return (
    <li className="cartao px-4 py-3 transition-shadow hover:shadow-[0_8px_24px_-16px_rgba(0,30,80,0.35)]">
      <div className="grid grid-cols-[14px_96px_minmax(0,1.3fr)_minmax(0,1fr)_140px_110px_auto] items-center gap-3">
        <span className={cn('size-2.5 rounded-full ring-4 ring-nevoa', COR[l.cor].bolinha)} title={COR[l.cor].rotulo} />
        <button
          className="tipo-placa justify-self-start rounded-md border border-vw/25 bg-white px-2 py-0.5 text-left text-[14px] text-vw transition-colors hover:border-vw-acao hover:text-vw-acao"
          onClick={() => navegar(`/app/fila/${l.p.id}`)}
          title="Abrir a demanda"
        >
          {l.p.placa}
        </button>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-vw">{l.nome}</span>
          <span className="block truncate text-[12px] text-suave">
            {l.veiculo} · {l.p.loja?.codigo}
          </span>
        </span>
        <span className="truncate text-[13px] text-vw">{rotuloEtapa(l.etapa, l.p.documento_veiculo)}</span>
        <span className={cn('numeros text-[12px] font-semibold', COR[l.cor].texto)}>{textoPrazo(l)}</span>
        <span className="numeros text-[12px] text-suave">
          {l.dias === 0 ? 'entrou hoje' : `há ${l.dias} ${l.dias === 1 ? 'dia' : 'dias'}`}
        </span>
        <span className="relative flex items-center justify-end gap-1">
          {l.etapa === 'a_preparar' && (
            <>
              <Button
                variante="fantasma"
                tamanho="sm"
                onClick={onRequerimento}
                disabled={!l.p.numero_nf}
                title={
                  l.p.numero_nf
                    ? 'Gerar o requerimento da ATPV-e (procuração + nota fiscal)'
                    : 'O requerimento fica disponível quando a nota fiscal chegar'
                }
              >
                <FileText className="size-3.5" aria-hidden /> Requerimento
              </Button>
              <Button variante="fantasma" tamanho="sm" onClick={onAcordo} title="Gerar o acordo (DUT físico)">
                <FileSignature className="size-3.5" aria-hidden /> Acordo
              </Button>
            </>
          )}
          {l.etapa !== 'finalizado' && (
            <Button
              variante="fantasma"
              tamanho="sm"
              onClick={() => setAnotando((v) => !v)}
              title={obs ? 'Editar a observação' : 'Adicionar observação'}
              aria-label="Observação"
              className={cn(obs && 'bg-atencao-fundo text-atencao')}
            >
              <MessageSquareText className="size-3.5" aria-hidden />
            </Button>
          )}
          <Button variante="fantasma" tamanho="sm" onClick={onPasta} title="Abrir a pasta do carro">
            <FolderOpen className="size-3.5" aria-hidden />
          </Button>
          <BotaoAvancar l={l} ocupado={ocupado} onAvancar={onAvancar} />
          {anotando && <Observacao l={l} onFechar={() => setAnotando(false)} />}
        </span>
      </div>
      {obs && (
        <p className="mt-2 ml-[122px] truncate rounded-lg bg-atencao-fundo px-2.5 py-1 text-[12px] font-medium text-atencao" title={obs}>
          {obs}
        </p>
      )}
    </li>
  )
}

const TIPOS_REVISAO: TipoDocumento[] = [
  'proposta',
  'nota_fiscal',
  'comprovante',
  'atpv',
  'atpv_assinada',
  'acordo_assinado',
  'procuracao_cliente',
  'contrato_social',
  'outro'
]

/** Um PDF que o sistema não arquivou sozinho: alguém escolhe a venda. */
function Revisao({ lido }: { lido: ArquivoLido }): React.JSX.Element {
  const queryClient = useQueryClient()
  const { leitura } = lido
  const [placa, setPlaca] = useState(leitura.placas[0] ?? '')
  const [demandaId, setDemandaId] = useState('')
  const [tipo, setTipo] = useState<TipoDocumento>(leitura.tipo ?? 'outro')
  const [numero, setNumero] = useState(leitura.numero ?? '')
  const [data, setData] = useState(leitura.data ?? '')
  const [ignorar, setIgnorar] = useState(false)
  const [falha, setFalha] = useState<string | null>(null)

  const candidatas = useQuery({
    queryKey: ['documentos', 'candidatas', placa.toUpperCase()],
    queryFn: () => candidatasDasPlacas([placa]),
    enabled: placaValida(placa)
  })
  const escolhida = demandaId || (candidatas.data?.length === 1 ? candidatas.data[0].id : '')
  const comNumero = tipo === 'proposta' || tipo === 'nota_fiscal'
  const outroComprador = /outro comprador/i.test(falha ?? lido.motivo ?? '')

  const arquivar = useMutation({
    mutationFn: () =>
      processarArquivo(lido, {
        demandaId: escolhida,
        tipo,
        numero: numero.trim() || null,
        data: data || null,
        ignorarComprador: ignorar
      }),
    onMutate: () => setFalha(null),
    onSuccess: (r) => {
      if (r.tipo === 'revisar') return setFalha(r.motivo)
      void queryClient.invalidateQueries({ queryKey: ['documentos'] })
      void queryClient.invalidateQueries({ queryKey: ['fila'] })
    }
  })
  const abrir = useMutation({
    mutationFn: () =>
      window.esteira.documentos.abrir({ base: 'repasse', caminho: `_Revisar/${lido.arquivo}` })
  })
  const pronto =
    !!escolhida &&
    (!comNumero || (numero.trim() !== '' && data !== '')) &&
    (!outroComprador || ignorar)

  return (
    <li className="cartao flex flex-col gap-2.5 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold text-vw">{lido.arquivo}</span>
        <button
          className="shrink-0 text-[13px] font-semibold text-vw-acao hover:underline"
          onClick={() => abrir.mutate()}
        >
          Abrir o PDF
        </button>
      </div>
      <p className="text-[13px] text-alerta-parado">{lido.motivo ?? 'Aguardando conferência.'}</p>
      {/* Antes a falha só trocava o texto acima, quase sempre pelo mesmo motivo:
          parecia que o clique não fazia nada. */}
      {falha && <Mensagem tom="erro">Não arquivou: {falha}</Mensagem>}
      <div className="grid grid-cols-[110px_minmax(0,1fr)_150px_120px_140px_auto] items-end gap-2">
        <label className="flex flex-col gap-1 text-[12px] font-medium text-suave">
          Placa
          <Input
            className="tipo-placa h-9 uppercase"
            value={placa}
            maxLength={8}
            onChange={(e) => {
              setPlaca(e.target.value)
              setDemandaId('')
            }}
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-suave">
          Venda
          <Selecao className="h-9" value={escolhida} onChange={(e) => setDemandaId(e.target.value)}>
            <option value="">
              {candidatas.data?.length
                ? 'Escolher…'
                : placaValida(placa)
                  ? 'Nenhuma venda dessa placa'
                  : 'Digite a placa'}
            </option>
            {candidatas.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {CODIGO_DEMANDA(c.codigo)} · {ROTULO_STATUS[c.status]} · {c.lojista?.razao_social}
              </option>
            ))}
          </Selecao>
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-suave">
          Documento
          <Selecao
            className="h-9"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoDocumento)}
          >
            {TIPOS_REVISAO.map((t) => (
              <option key={t} value={t}>
                {ROTULO_DOCUMENTO[t]}
              </option>
            ))}
          </Selecao>
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-suave">
          Número
          <Input
            className="numeros h-9"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-suave">
          Data de emissão
          <Input
            type="date"
            className="numeros h-9"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </label>
        <Button
          tamanho="sm"
          onClick={() => arquivar.mutate()}
          disabled={!pronto || arquivar.isPending}
        >
          {arquivar.isPending ? 'Arquivando…' : 'Arquivar'}
        </Button>
      </div>
      {outroComprador && (
        <label className="flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            className="size-4 accent-vw-acao"
            checked={ignorar}
            onChange={(e) => setIgnorar(e.target.checked)}
          />
          Conferi: o documento é mesmo desta venda, apesar do comprador diferente.
        </label>
      )}
      {(arquivar.isError || abrir.isError) && (
        <Mensagem tom="erro">{mensagemErro(arquivar.error ?? abrir.error)}</Mensagem>
      )}
    </li>
  )
}

export function Documentos(): React.JSX.Element {
  const queryClient = useQueryClient()
  const online = useOnline()
  const { perfil } = useAuth()
  const ehRepasse = perfil?.papel === 'repasse' || perfil?.papel === 'documentos'
  const processos = useQuery({
    queryKey: CHAVES_DOCUMENTOS.processos,
    queryFn: listarProcessos,
    refetchInterval: 60_000
  })
  const status = useQuery({
    queryKey: CHAVES_DOCUMENTOS.status,
    queryFn: () => window.esteira.documentos.status(),
    staleTime: 60_000
  })
  const revisar = useQuery({
    queryKey: CHAVES_DOCUMENTOS.revisar,
    queryFn: () => window.esteira.documentos.revisar(),
    enabled: ehRepasse && !!status.data?.acessivel,
    refetchInterval: 60_000
  })

  const antesDaNf = useAntesDaNf()
  const [aba, setAba] = useState<EtapaDocumento | 'todos' | 'antes_nf'>('todos')
  const [cor, setCor] = useState<CorPrazo | null>(null)
  const [loja, setLoja] = useState('')
  const [busca, setBusca] = useState('')
  const [gerar, setGerar] = useState<{ p: Processo; chave: 'acordo' | 'requerimento' } | null>(
    null
  )

  const atualizar = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['documentos'] })
    void queryClient.invalidateQueries({ queryKey: ['fila'] })
  }
  const avancar = useMutation({
    mutationFn: async (p: { id: string } & Avanco) => {
      if (p.tipo) await definirDocumentoVeiculo(p.id, p.tipo)
      return avancarEtapa(p.id, p.para)
    },
    onSuccess: atualizar,
    onError: atualizar
  })
  const [confirmarTodos, setConfirmarTodos] = useState(false)
  const concluirTodos = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await avancarEtapa(id, 'entregue')
    },
    onSettled: () => {
      setConfirmarTodos(false)
      atualizar()
    }
  })
  const abrir = useMutation({
    mutationFn: (caminho: string) =>
      window.esteira.documentos.abrir({ base: 'repasse', caminho, criar: caminho !== '' })
  })
  const abrirPastaCarro = useMutation({
    mutationFn: async (p: Processo) =>
      window.esteira.documentos.abrir({
        base: 'repasse',
        caminho: await garantirPasta(p),
        criar: true
      }),
    onSuccess: atualizar
  })

  const linhas = useMemo(() => {
    const hoje = new Date()
    return (processos.data ?? [])
      .map((p) => montar(p, hoje))
      .filter((l): l is Linha => l !== null)
      .sort((a, b) => ORDEM_COR[a.cor] - ORDEM_COR[b.cor] || b.dias - a.dias)
  }, [processos.data])

  const lojas = useMemo(
    () =>
      [
        ...new Set(
          [...linhas.map((l) => l.p), ...(antesDaNf.data ?? [])].map((p) => p.loja?.codigo).filter((c): c is string => !!c)
        )
      ].sort(),
    [linhas, antesDaNf.data]
  )
  const termo = busca.trim().toLowerCase()
  // Placa com ou sem traço/espaço, no formato antigo ou Mercosul (IWZ5887 = IWZ5I87).
  const soLetras = (t: string): string => t.toLowerCase().replace(/[^a-z0-9]/g, '')
  const termoPlaca = soLetras(termo)
  const termoMercosul = placaParaMercosul(termo)
  const daBusca = linhas.filter(
    (l) =>
      (!loja || l.p.loja?.codigo === loja) &&
      (!termo ||
        (!!termoPlaca && soLetras(l.p.placa).includes(termoPlaca)) ||
        (!!termoMercosul && placaParaMercosul(l.p.placa) === termoMercosul) ||
        l.nome.toLowerCase().includes(termo) ||
        l.veiculo.toLowerCase().includes(termo))
  )
  const daAba = daBusca.filter((l) => aba === 'todos' || l.etapa === aba)
  const antesFiltrada = filtrarAntesDaNf(antesDaNf.data ?? [], busca, loja)
  const visiveis = daAba.filter((l) => !cor || l.cor === cor)
  const contaCor = (c: CorPrazo): number => daAba.filter((l) => l.cor === c).length

  const finalizados = daBusca.filter((l) => l.etapa === 'finalizado')
  const ocupado = avancar.isPending || concluirTodos.isPending || !online
  const erro =
    processos.error ??
    avancar.error ??
    concluirTodos.error ??
    abrir.error ??
    abrirPastaCarro.error ??
    revisar.error

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-col gap-4 border-b border-linha bg-white px-8 pt-6 pb-4">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-[26px] font-semibold tracking-tight text-vw">Documentos</h1>
          <span className="numeros rounded-full bg-nevoa px-2.5 py-1 text-[12px] font-medium text-suave">
            {linhas.length} {linhas.length === 1 ? 'processo' : 'processos'} em andamento
          </span>
          <span className="ml-auto flex gap-2">
            {(['vermelho', 'amarelo', 'verde'] as const).map((c) => (
              <button
                key={c}
                aria-pressed={cor === c}
                onClick={() => setCor(cor === c ? null : c)}
                className={cn(
                  'flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium text-vw transition-colors',
                  cor === c
                    ? 'border-vw bg-vw text-white'
                    : 'border-linha bg-white hover:border-vw/40 hover:bg-nevoa'
                )}
              >
                <span className={cn('size-2.5 rounded-full', COR[c].bolinha)} />
                {COR[c].rotulo} <span className="numeros font-semibold">{contaCor(c)}</span>
              </button>
            ))}
            {ehRepasse && (
              <Button
                variante="secundario"
                tamanho="sm"
                onClick={() => abrir.mutate('_Entrada')}
                disabled={!status.data?.acessivel}
              >
                <FolderOpen className="size-3.5" aria-hidden /> Pasta de entrada
              </Button>
            )}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <nav className="flex gap-1 rounded-full bg-nevoa p-1" aria-label="Etapas">
            <button
              aria-pressed={aba === 'antes_nf'}
              onClick={() => setAba('antes_nf')}
              title="Vendas com proposta, ainda sem nota fiscal"
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors',
                aba === 'antes_nf' ? 'bg-white text-vw shadow-[0_1px_3px_rgba(0,30,80,0.15)]' : 'text-suave hover:text-vw'
              )}
            >
              Antes da NF{' '}
              <span
                className={cn(
                  'numeros rounded-full px-1.5 text-[11px] font-semibold',
                  aba === 'antes_nf' ? 'bg-vw-acao text-white' : 'bg-white/70'
                )}
              >
                {antesFiltrada.length}
              </span>
            </button>
            <span aria-hidden className="mx-1 my-1.5 w-px bg-linha" />
            {(['todos', ...ABAS] as const).map((e) => {
              const n = e === 'todos' ? daBusca.length : daBusca.filter((l) => l.etapa === e).length
              return (
                <button
                  key={e}
                  aria-pressed={aba === e}
                  onClick={() => setAba(e)}
                  className={cn(
                    'flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors',
                    aba === e
                      ? 'bg-white text-vw shadow-[0_1px_3px_rgba(0,30,80,0.15)]'
                      : 'text-suave hover:text-vw'
                  )}
                >
                  {e === 'todos' ? 'Todos' : (ROTULO_ABA[e] ?? INFO_ETAPA[e].rotulo)}{' '}
                  <span className={cn('numeros rounded-full px-1.5 text-[11px] font-semibold', aba === e ? 'bg-vw-acao text-white' : 'bg-white/70')}>{n}</span>
                </button>
              )
            })}
          </nav>
          <span className="ml-auto flex items-center gap-2">
            {aba === 'finalizado' &&
              finalizados.length > 0 &&
              (confirmarTodos ? (
                <span className="flex items-center gap-1.5 rounded-full bg-superficie-selecionada py-1 pr-1 pl-3 text-[13px] font-medium text-vw">
                  Concluir {finalizados.length} {finalizados.length === 1 ? 'venda' : 'vendas'}?
                  <Button
                    tamanho="sm"
                    disabled={ocupado}
                    onClick={() => concluirTodos.mutate(finalizados.map((l) => l.p.id))}
                  >
                    {concluirTodos.isPending ? 'Concluindo…' : 'Confirmar'}
                  </Button>
                  <Button variante="secundario" tamanho="sm" onClick={() => setConfirmarTodos(false)}>
                    Cancelar
                  </Button>
                </span>
              ) : (
                <Button tamanho="sm" disabled={ocupado} onClick={() => setConfirmarTodos(true)}>
                  <CheckCheck className="size-3.5" aria-hidden /> Concluir todos
                </Button>
              ))}
            <Selecao className="h-9 w-40" value={loja} onChange={(e) => setLoja(e.target.value)}>
              <option value="">Todas as lojas</option>
              {lojas.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Selecao>
            <label className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3.5 size-4 text-suave" aria-hidden />
              <Input
                className="h-9 w-64 rounded-full bg-nevoa pl-10 hover:bg-white focus-visible:bg-white"
                placeholder="Placa, lojista ou veículo"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </label>
          </span>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-auto bg-nevoa px-8 py-6">
        {status.data && !status.data.acessivel && (
          <div className="mb-3">
            <Mensagem tom="alerta">
              A pasta do Repasse ({status.data.repasse}) não está acessível neste computador. As
              etapas funcionam; os arquivos, não.
            </Mensagem>
          </div>
        )}
        {erro && (
          <div className="mb-3">
            <Mensagem tom="erro">{mensagemErro(erro)}</Mensagem>
          </div>
        )}

        {!!revisar.data?.length && (
          <details className="mb-4 overflow-hidden rounded-2xl border border-alerta-parado/25 bg-white">
            <summary className="cursor-pointer bg-erro-fundo px-4 py-3 text-[13px] font-semibold text-alerta-parado">
              {revisar.data.length} {revisar.data.length === 1 ? 'PDF' : 'PDFs'} para revisar — o
              sistema ficou em dúvida e não arquivou
            </summary>
            <ul className="flex flex-col gap-2 bg-nevoa p-3">
              {revisar.data.map((lido) => (
                <Revisao key={lido.arquivo} lido={lido} />
              ))}
            </ul>
          </details>
        )}

        {aba === 'antes_nf' ? (
          <AntesDaNf
            lista={antesFiltrada}
            carregando={antesDaNf.isLoading}
            podeEditar={ehRepasse}
            onAcordo={(p) => setGerar({ p, chave: 'acordo' })}
          />
        ) : visiveis.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-linha bg-white px-4 py-16 text-center text-[14px] text-suave">
            {processos.isLoading ? 'Carregando…' : 'Nenhum processo com esses filtros.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {visiveis.map((l) => (
              <LinhaProcesso
                key={l.p.id}
                l={l}
                ocupado={ocupado}
                onAvancar={(a) => avancar.mutate({ id: l.p.id, ...a })}
                onAcordo={() => setGerar({ p: l.p, chave: 'acordo' })}
                onRequerimento={() => setGerar({ p: l.p, chave: 'requerimento' })}
                onPasta={() => abrirPastaCarro.mutate(l.p)}
              />
            ))}
          </ul>
        )}
      </div>
      {gerar && (
        <GerarDocumento
          key={`${gerar.p.id}-${gerar.chave}`}
          processo={gerar.p}
          chave={gerar.chave}
          onFechar={() => setGerar(null)}
        />
      )}
    </div>
  )
}
