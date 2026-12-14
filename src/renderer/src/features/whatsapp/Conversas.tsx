// Conversas do WhatsApp com os lojistas, dentro da Esteira. As mensagens saem
// pela fila do Supabase (o n8n do PC da loja envia pelo Evolution) e chegam
// pelo mesmo caminho; a tela atualiza ao vivo pelo Realtime.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { Check, CheckCheck, Clock, AlertCircle, MessageCircle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { formatarWhatsapp } from '@shared/whatsapp'
import { useAuth } from '@renderer/app/auth'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/campo'
import { AreaTexto, Mensagem } from '@renderer/features/vendas/componentes'
import { useOnline } from '@renderer/hooks/useOnline'
import { mensagemErro } from '@renderer/lib/erros'
import { cn } from '@renderer/lib/utils'
import {
  apagarConversa,
  enviarWhatsapp,
  listarConversas,
  listarMensagens,
  marcarLida,
  ROTULO_ENVIO,
  statusWhatsapp,
  type Conversa,
  type MensagemWhats
} from './api'

const nomeConversa = (c: Conversa): string =>
  c.lojista?.nome_fantasia ||
  c.lojista?.razao_social ||
  c.nome ||
  (c.grupo ? 'Grupo' : formatarWhatsapp(c.whatsapp))

function quando(iso: string | null): string {
  if (!iso) return ''
  const d = parseISO(iso)
  if (isToday(d)) return format(d, 'HH:mm')
  if (isYesterday(d)) return 'ontem'
  return format(d, 'dd/MM')
}

function Tique({ m }: { m: MensagemWhats }): React.JSX.Element | null {
  if (m.direcao === 'entrada') return null
  const titulo = ROTULO_ENVIO[m.status] ?? m.status
  const cls = 'size-3.5 shrink-0'
  if (m.status === 'pendente' || m.status === 'enviando')
    return <Clock className={cls} aria-label={titulo} />
  if (m.status === 'enviada') return <Check className={cls} aria-label={titulo} />
  if (m.status === 'entregue') return <CheckCheck className={cls} aria-label={titulo} />
  if (m.status === 'lida')
    return <CheckCheck className={cn(cls, 'text-sky-600')} aria-label={titulo} />
  return <AlertCircle className={cn(cls, 'text-erro')} aria-label={titulo} />
}

function Status(): React.JSX.Element | null {
  // O n8n atualiza a cada minuto; mais de 3 min sem notícia = PC da loja desligado.
  const status = useQuery({
    queryKey: ['whatsapp', 'status'],
    queryFn: async () => {
      const s = await statusWhatsapp()
      return s && { ...s, velho: Date.now() - new Date(s.atualizado_em).getTime() > 3 * 60_000 }
    },
    refetchInterval: 60_000
  })
  const servidor = useQuery({
    queryKey: ['whatsapp', 'servidor'],
    queryFn: () => window.esteira.whatsapp.servidor(),
    staleTime: Infinity
  })
  const reconectar = useMutation({
    mutationFn: () => window.esteira.whatsapp.reconectar(),
    onSettled: () => void status.refetch()
  })
  if (!status.data) return null
  const velho = status.data.velho
  const ok = status.data.conectado && !velho
  return (
    <span className="flex flex-col items-end gap-0.5">
      <span
        className={cn(
          'flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium',
          ok ? 'bg-ok-fundo text-ok' : 'bg-atencao-fundo text-alerta-parado'
        )}
      >
        <span
          aria-hidden
          className={cn('size-2 rounded-full', ok ? 'bg-ok' : 'bg-alerta-parado')}
        />
        {ok
          ? 'WhatsApp conectado'
          : velho
            ? 'Servidor do WhatsApp desligado'
            : 'WhatsApp desconectado'}
      </span>
      {servidor.data?.instalado && (
        <button
          className="text-[12px] font-medium text-vw-acao hover:underline disabled:opacity-50"
          onClick={() => reconectar.mutate()}
          disabled={reconectar.isPending}
          title="Use quando as mensagens pararem de sair, por exemplo depois de o PC hibernar"
        >
          {reconectar.isPending
            ? 'Reconectando…'
            : reconectar.isSuccess
              ? 'Reconectado ✓'
              : 'Reconectar WhatsApp'}
        </button>
      )}
      {reconectar.isError && (
        <span className="text-[12px] text-erro">{mensagemErro(reconectar.error)}</span>
      )}
    </span>
  )
}

function Conversa({ conversa }: { conversa: Conversa }): React.JSX.Element {
  const online = useOnline()
  const queryClient = useQueryClient()
  const navegar = useNavigate()
  const { perfil } = useAuth()
  const podeApagar = perfil?.papel === 'repasse' && !conversa.grupo
  const apagar = useMutation({
    mutationFn: () => apagarConversa(conversa.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['whatsapp'] })
      navegar('/app/whatsapp', { replace: true })
    }
  })
  const [texto, setTexto] = useState('')
  const fim = useRef<HTMLDivElement>(null)
  const mensagens = useQuery({
    queryKey: ['whatsapp', 'mensagens', conversa.id],
    queryFn: () => listarMensagens(conversa.id)
  })
  const enviar = useMutation({
    mutationFn: (t: string) => enviarWhatsapp(conversa.id, t),
    onSuccess: () => {
      setTexto('')
      void queryClient.invalidateQueries({ queryKey: ['whatsapp'] })
    }
  })

  useEffect(() => {
    if (conversa.nao_lidas > 0) {
      void marcarLida(conversa.id).then(() =>
        queryClient.invalidateQueries({ queryKey: ['whatsapp', 'conversas'] })
      )
    }
  }, [conversa.id, conversa.nao_lidas, queryClient])

  // Chaves: scrollIntoView devolve uma Promise no Chromium novo, e o React a
  // trataria como função de limpeza ("destroy_ is not a function").
  useEffect(() => {
    void fim.current?.scrollIntoView({ block: 'end' })
  }, [mensagens.data?.length])

  function mandar(e?: FormEvent): void {
    e?.preventDefault()
    if (texto.trim() && !enviar.isPending) enviar.mutate(texto.trim())
  }
  function tecla(e: KeyboardEvent<HTMLTextAreaElement>): void {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      mandar()
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b border-linha bg-superficie px-6 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[16px] font-semibold text-vw">{nomeConversa(conversa)}</p>
          {podeApagar && (
            <button
              className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium text-suave transition-colors hover:bg-erro-fundo hover:text-erro"
              onClick={() => {
                if (
                  window.confirm(
                    `Apagar a conversa com ${nomeConversa(conversa)} da Esteira e não mostrar mais mensagens desse número? No celular nada muda.`
                  )
                )
                  apagar.mutate()
              }}
              disabled={apagar.isPending}
            >
              {apagar.isPending ? 'Apagando…' : 'Apagar e bloquear'}
            </button>
          )}
        </div>
        {apagar.isError && <Mensagem tom="erro">{mensagemErro(apagar.error)}</Mensagem>}
        <p className="numeros text-[13px] text-suave">
          {conversa.grupo ? (
            'Grupo do WhatsApp · PDFs de ATPV que chegam aqui são arquivados sozinhos na pasta do carro'
          ) : (
            <>
              {formatarWhatsapp(conversa.whatsapp)}
              {conversa.lojista && conversa.nome && ` · no WhatsApp: ${conversa.nome}`}
              {!conversa.lojista && ' · número não cadastrado como lojista'}
            </>
          )}
        </p>
      </header>
      <div className="min-h-0 flex-1 overflow-auto bg-nevoa px-6 py-5">
        {mensagens.isError && <Mensagem tom="erro">{mensagemErro(mensagens.error)}</Mensagem>}
        <ol className="flex flex-col gap-2">
          {mensagens.data?.map((m) => (
            <li
              key={m.id}
              className={cn('flex', m.direcao === 'saida' ? 'justify-end' : 'justify-start')}
            >
              <div
                className={cn(
                  'max-w-[70%] rounded-2xl border px-3.5 py-2 text-[14px] shadow-[0_1px_1px_rgba(0,30,80,0.04)]',
                  m.direcao === 'saida'
                    ? 'rounded-br-md border-[#cfe3d4] bg-[#e7f4ea]'
                    : 'rounded-bl-md border-linha bg-superficie',
                  m.status === 'falhou' && 'border-erro/40'
                )}
              >
                {m.tipo === 'aviso_prazo' && (
                  <p className="mb-1 text-[11px] font-medium text-status-proposta-emitida">
                    Aviso de prazo automático
                  </p>
                )}
                {conversa.grupo && m.direcao === 'entrada' && m.autor_nome && (
                  <p className="mb-0.5 text-[12px] font-semibold text-vw-acao">{m.autor_nome}</p>
                )}
                <p className="whitespace-pre-wrap break-words">
                  {m.texto || (m.tipo === 'midia' ? '[mídia]' : '')}
                </p>
                <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-suave">
                  {m.direcao === 'saida' && m.autor?.nome && (
                    <span>{m.autor.nome.split(' ')[0]} ·</span>
                  )}
                  <span className="numeros">{format(parseISO(m.created_at), 'dd/MM HH:mm')}</span>
                  <Tique m={m} />
                </p>
                {m.status === 'falhou' && m.erro && (
                  <p className="mt-1 text-[12px] text-erro">{m.erro}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
        {mensagens.data?.length === 0 && (
          <p className="text-center text-suave">Nenhuma mensagem ainda.</p>
        )}
        <div ref={fim} />
      </div>
      <form
        onSubmit={mandar}
        className="flex items-end gap-3 border-t border-linha bg-superficie px-6 py-3.5"
      >
        <AreaTexto
          aria-label="Mensagem"
          placeholder="Escreva a mensagem. Enter envia, Shift+Enter quebra a linha."
          className="min-h-11 flex-1 resize-none rounded-2xl"
          rows={2}
          maxLength={4000}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={tecla}
        />
        <Button type="submit" disabled={!texto.trim() || enviar.isPending || !online}>
          {enviar.isPending ? 'Enviando…' : 'Enviar'}
        </Button>
      </form>
      {enviar.isError && (
        <div className="px-5 pb-3">
          <Mensagem tom="erro">{mensagemErro(enviar.error)}</Mensagem>
        </div>
      )}
    </div>
  )
}

export function Conversas(): React.JSX.Element {
  const { id } = useParams()
  const navegar = useNavigate()
  const [busca, setBusca] = useState('')
  const conversas = useQuery({ queryKey: ['whatsapp', 'conversas'], queryFn: listarConversas })
  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase()
    const digitos = t.replace(/\D/g, '')
    if (!t) return conversas.data ?? []
    return (conversas.data ?? []).filter(
      (c) =>
        nomeConversa(c).toLowerCase().includes(t) ||
        (digitos.length >= 4 && !c.grupo && c.whatsapp.includes(digitos))
    )
  }, [conversas.data, busca])
  const atual = conversas.data?.find((c) => c.id === id) ?? null

  return (
    <div className="grid h-full grid-cols-[320px_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col border-r border-linha bg-superficie">
        <div className="flex flex-col gap-3 border-b border-linha px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[22px] font-semibold text-vw">WhatsApp</h1>
            <Status />
          </div>
          <Input
            type="search"
            className="h-9 rounded-full"
            placeholder="Buscar lojista ou número"
            aria-label="Buscar conversas"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <ul className="min-h-0 flex-1 overflow-auto" aria-label="Conversas">
          {conversas.isError && <p className="p-4 text-erro">{mensagemErro(conversas.error)}</p>}
          {visiveis.map((c) => (
            <li key={c.id} className="px-2 pt-1">
              <button
                onClick={() => navegar(`/app/whatsapp/${c.id}`, { replace: true })}
                aria-current={c.id === id}
                className={cn(
                  'flex w-full flex-col gap-0.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-nevoa',
                  c.id === id && 'bg-superficie-selecionada hover:bg-superficie-selecionada'
                )}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      'min-w-0 flex-1 truncate text-vw',
                      c.nao_lidas > 0 && 'font-semibold'
                    )}
                  >
                    {nomeConversa(c)}
                  </span>
                  <span className="numeros shrink-0 text-[12px] text-suave">
                    {quando(c.ultima_mensagem_em)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[13px] text-suave">
                    {c.ultima_mensagem ?? 'Sem mensagens'}
                  </span>
                  {c.nao_lidas > 0 && (
                    <span className="numeros min-w-5 rounded-full bg-ok px-1.5 text-center text-[11px] leading-5 font-semibold text-white">
                      {c.nao_lidas}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
          {conversas.data && visiveis.length === 0 && (
            <p className="p-6 text-center text-[13px] text-suave">
              {busca
                ? 'Nenhuma conversa encontrada.'
                : 'As conversas aparecem aqui quando um aviso sai ou um lojista manda mensagem.'}
            </p>
          )}
        </ul>
      </div>
      <section className="min-h-0" aria-label="Conversa">
        {atual ? (
          <Conversa key={atual.id} conversa={atual} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-nevoa px-8 text-center text-suave">
            <span className="grid size-14 place-items-center rounded-full bg-superficie text-vw-acao ring-1 ring-linha">
              <MessageCircle className="size-6" aria-hidden />
            </span>
            Escolha uma conversa na lista.
          </div>
        )}
      </section>
    </div>
  )
}
