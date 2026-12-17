// Linkagem viva: realtime em linkagens + linkagem_ponte e, por garantia, a cada 15 s.
// Pedidos em "consultando" são consultados no Bravos pelo próprio app (Oracle,
// só leitura); a ponte fica só com a gravação.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import {
  ponteOnline,
  type Linkagem,
  type StatusBravos,
  type StatusLinkagem,
  type StatusPonte
} from '@shared/linkagem'
import { useAuth } from '@renderer/app/auth'
import { supabase } from '@renderer/lib/supabase'
import {
  CHAVES_LINKAGEM,
  contarPendentes,
  ehAprovador,
  listarLinkagens,
  registrarConsulta,
  statusPonte
} from './api'

const QUINZE_SEGUNDOS = 15_000

/** Se a pessoa logada é da mesa de avaliação (linkagem_aprovadores). */
export function useEhAprovador(): { ehAprovador: boolean; carregando: boolean } {
  const { perfil } = useAuth()
  const ativo = !!perfil?.ativo
  const q = useQuery({
    queryKey: CHAVES_LINKAGEM.aprovador(perfil?.id),
    queryFn: ehAprovador,
    enabled: ativo,
    staleTime: 5 * 60_000
  })
  return { ehAprovador: q.data === true, carregando: ativo && q.isPending }
}

let canais = 0

/** Assina mudanças de linkagens e da ponte; invalida as consultas da linkagem. */
function useAoVivo(ativo: boolean, aoMudar?: (linha: Mudanca) => void): void {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!ativo) return
    const invalidar = (): void =>
      void queryClient.invalidateQueries({ queryKey: CHAVES_LINKAGEM.tudo })
    const canal = supabase
      .channel(`linkagem-${++canais}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'linkagens' }, (evento) => {
        invalidar()
        if (evento.eventType !== 'DELETE') aoMudar?.(evento.new as never)
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'linkagem_ponte' },
        () => void queryClient.invalidateQueries({ queryKey: CHAVES_LINKAGEM.ponte })
      )
      .subscribe()
    window.addEventListener('online', invalidar)
    return () => {
      window.removeEventListener('online', invalidar)
      void supabase.removeChannel(canal)
    }
  }, [ativo, queryClient, aoMudar])
}

/** Lista de pedidos: "minhas" (do vendedor) ou "todas" (mesa de avaliação). */
export interface DadosLinkagem {
  itens: Linkagem[]
  carregando: boolean
  erro: string | null
  recarregar: () => void
  ponte: StatusPonte | null
  ponteOk: boolean
  /** Leitura direta do Bravos neste PC. */
  bravos: StatusBravos | null
}

export function useLinkagens(escopo: 'todas' | 'minhas'): DadosLinkagem {
  const { perfil } = useAuth()
  const uid = perfil?.id
  useAoVivo(!!uid)
  const lista = useQuery({
    queryKey: CHAVES_LINKAGEM.lista(escopo, uid),
    queryFn: () => listarLinkagens(escopo === 'minhas' ? uid : undefined),
    enabled: !!uid,
    refetchInterval: QUINZE_SEGUNDOS
  })
  const ponte = useQuery({
    queryKey: CHAVES_LINKAGEM.ponte,
    queryFn: statusPonte,
    refetchInterval: QUINZE_SEGUNDOS,
    enabled: !!uid
  })
  const bravos = useQuery({
    queryKey: CHAVES_LINKAGEM.bravos,
    queryFn: () => window.esteira.bravos.status(),
    refetchInterval: QUINZE_SEGUNDOS,
    enabled: !!uid
  })
  useConsultaNoBravos(lista.data)
  return {
    itens: lista.data ?? [],
    carregando: lista.isPending,
    erro: lista.error ? lista.error.message : null,
    recarregar: () => void lista.refetch(),
    ponte: ponte.data ?? null,
    ponteOk: ponteOnline(ponte.data),
    bravos: bravos.data ?? null
  }
}

// Consulta no Bravos -------------------------------------------------------

/** No módulo: Linkagem, Mesa e barra lateral não consultam o mesmo pedido duas vezes. */
const consultandoAgora = new Set<number>()
const proximaTentativa = new Map<number, number>()
const ESPERA_FALHA = 30_000

/**
 * Consulta no Bravos os pedidos visíveis ainda em "consultando": os do
 * vendedor no PC dele, todos na mesa de avaliação. Repetir é inofensivo: o
 * banco só aceita o primeiro resultado. Sem Bravos (rede/senha), tenta de
 * novo em 30 s e o pedido continua na fila.
 */
function useConsultaNoBravos(itens: Linkagem[] | undefined): void {
  const queryClient = useQueryClient()
  useEffect(() => {
    const agora = Date.now()
    const pendentes = (itens ?? []).filter(
      (l) =>
        l.status === 'consultando' &&
        !consultandoAgora.has(l.id) &&
        (proximaTentativa.get(l.id) ?? 0) <= agora
    )
    for (const l of pendentes) {
      consultandoAgora.add(l.id)
      void (async () => {
        try {
          const r = await window.esteira.bravos.consultar({
            cliente: Number(l.cliente),
            placa: l.placa,
            empresa: l.empresa
          })
          if (!r.ok && r.falhaConexao) {
            proximaTentativa.set(l.id, Date.now() + ESPERA_FALHA)
            return
          }
          await registrarConsulta(l.id, r)
          proximaTentativa.delete(l.id)
        } catch {
          proximaTentativa.set(l.id, Date.now() + ESPERA_FALHA)
        } finally {
          consultandoAgora.delete(l.id)
          void queryClient.invalidateQueries({ queryKey: CHAVES_LINKAGEM.tudo })
        }
      })()
    }
  }, [itens, queryClient])
}

const AVISAR_VENDEDOR: Partial<Record<StatusLinkagem, (placa: string) => [string, string]>> = {
  linkada: (p) => [`Linkagem pronta: ${p}`, 'A avaliação já está na loja no Bravos.'],
  recusada: (p) => [
    `Linkagem recusada: ${p}`,
    'A mesa de avaliação recusou. Abra para ver o motivo.'
  ],
  erro: (p) => [`Linkagem com erro: ${p}`, 'A mesa de avaliação já vê este pedido para resolver.']
}

/**
 * Para a barra lateral (Layout): diz se mostra a Mesa de avaliação, conta os
 * pedidos aguardando e avisa com notificação do Windows quando algo muda.
 */
export function useLinkagemNaBarra(): { ehAprovador: boolean; pendentes: number } {
  const { perfil } = useAuth()
  const uid = perfil?.id
  const { ehAprovador: aprovador } = useEhAprovador()
  const pendentes = useQuery({
    queryKey: CHAVES_LINKAGEM.pendentes,
    queryFn: contarPendentes,
    enabled: aprovador,
    refetchInterval: QUINZE_SEGUNDOS
  })

  // Último status conhecido: o realtime com RLS não manda o registro antigo.
  useEffect(() => {
    conhecidos.clear()
    if (!uid) return
    void supabase
      .from('linkagens')
      .select('id, status')
      .order('created_at', { ascending: false })
      .limit(300)
      .then(({ data }) => data?.forEach((l) => conhecidos.set(l.id, l.status)))
  }, [uid])

  useEffect(() => {
    definirEstado(uid, aprovador)
  }, [uid, aprovador])
  useAoVivo(!!uid, avisar)

  return { ehAprovador: aprovador, pendentes: aprovador ? (pendentes.data ?? 0) : 0 }
}

// Estado do único consumidor (o Layout), no módulo para o callback ser estável.
type Mudanca = { id: number; status: StatusLinkagem; solicitante: string; placa: string } | null
const conhecidos = new Map<number, StatusLinkagem>()
const estado: { uid?: string; aprovador: boolean } = { aprovador: false }

function definirEstado(uid: string | undefined, aprovador: boolean): void {
  estado.uid = uid
  estado.aprovador = aprovador
}

function avisar(l: Mudanca): void {
  const uid = estado.uid
  if (!l || !uid) return
  const antes = conhecidos.get(l.id)
  conhecidos.set(l.id, l.status)
  if (antes === l.status) return
  if (l.solicitante === uid && antes !== undefined) {
    const texto = AVISAR_VENDEDOR[l.status]?.(l.placa)
    if (texto)
      void window.esteira.app.notificar({ titulo: texto[0], corpo: texto[1], rota: '/linkagem' })
  }
  if (estado.aprovador && l.status === 'aguardando_aprovacao' && l.solicitante !== uid) {
    void window.esteira.app.notificar({
      titulo: `Linkagem para aprovar: ${l.placa}`,
      corpo: 'Um pedido chegou na mesa de avaliação.',
      rota: '/mesa'
    })
  }
}
