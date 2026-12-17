// Linkagem: tabelas e RPCs da migration 20261212200000_linkagem.sql.
// Quem fala com o Bravos é a ponte; aqui só lemos e pedimos.
import {
  lojaLinkavel,
  numeroOuNulo,
  traduzirErroLinkagem,
  type Linkagem,
  type LojaLinkagem,
  type OrigemAvaliacao,
  type ResultadoConsultaBravos,
  type StatusPonte
} from '@shared/linkagem'
import { supabase } from '@renderer/lib/supabase'

const COLUNAS = '*, loja:lojas(id, codigo, nome)'

interface Linha {
  [chave: string]: unknown
  valor_avaliado: number | string | null
  valor_aprovado: number | string | null
  avisos: string[] | null
  origem: unknown
  loja: LojaLinkagem | null
}

function paraLinkagem(l: Linha): Linkagem {
  return {
    ...(l as unknown as Linkagem),
    valor_avaliado: numeroOuNulo(l.valor_avaliado),
    valor_aprovado: numeroOuNulo(l.valor_aprovado),
    avisos: l.avisos ?? [],
    origem: (l.origem as OrigemAvaliacao | null) ?? null,
    loja: l.loja ?? { id: 0, codigo: '?', nome: '' }
  }
}

export const CHAVES_LINKAGEM = {
  tudo: ['linkagem'] as const,
  lista: (escopo: 'todas' | 'minhas', uid?: string) =>
    ['linkagem', 'lista', escopo, uid ?? null] as const,
  pendentes: ['linkagem', 'pendentes'] as const,
  ponte: ['linkagem', 'ponte'] as const,
  bravos: ['linkagem', 'bravos'] as const,
  lojas: ['linkagem', 'lojas'] as const,
  aprovador: (uid?: string) => ['linkagem', 'aprovador', uid ?? null] as const
}

export async function ehAprovador(): Promise<boolean> {
  const { data, error } = await supabase.rpc('eh_aprovador_linkagem')
  if (error) throw traduzirErroLinkagem(error)
  return data === true
}

export async function listarLojasLinkagem(): Promise<LojaLinkagem[]> {
  const { data, error } = await supabase
    .from('lojas')
    .select('id, codigo, nome')
    .eq('ativa', true)
    .order('codigo')
  if (error) throw traduzirErroLinkagem(error)
  return (data ?? []).filter((l) => lojaLinkavel(l.codigo))
}

/** `solicitante` filtra os pedidos de uma pessoa; sem ele, todos que o RLS deixar ver. */
export async function listarLinkagens(solicitante?: string): Promise<Linkagem[]> {
  let q = supabase
    .from('linkagens')
    .select(COLUNAS)
    .order('created_at', { ascending: false })
    .limit(300)
  if (solicitante) q = q.eq('solicitante', solicitante)
  const { data, error } = await q
  if (error) throw traduzirErroLinkagem(error)
  return (data as unknown as Linha[]).map(paraLinkagem)
}

export async function contarPendentes(): Promise<number> {
  const { count, error } = await supabase
    .from('linkagens')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'aguardando_aprovacao')
  if (error) throw traduzirErroLinkagem(error)
  return count ?? 0
}

export async function solicitarLinkagem(
  cliente: number,
  placa: string,
  lojaCodigo: string
): Promise<Linkagem> {
  const { data, error } = await supabase.rpc('solicitar_linkagem', {
    p_cliente: cliente,
    p_placa: placa,
    p_loja: lojaCodigo
  })
  if (error) throw traduzirErroLinkagem(error)
  const { data: linha, error: e2 } = await supabase
    .from('linkagens')
    .select(COLUNAS)
    .eq('id', data.id)
    .single()
  if (e2) throw traduzirErroLinkagem(e2)
  return paraLinkagem(linha as unknown as Linha)
}

export async function cancelarLinkagem(id: number): Promise<void> {
  const { error } = await supabase.rpc('cancelar_linkagem', { p_id: id })
  if (error) throw traduzirErroLinkagem(error)
}

export async function aprovarLinkagem(
  id: number,
  valor: number,
  confirmarVencida: boolean
): Promise<void> {
  const { error } = await supabase.rpc('aprovar_linkagem', {
    p_id: id,
    p_valor: valor,
    p_confirmar_vencida: confirmarVencida
  })
  if (error) throw traduzirErroLinkagem(error)
}

export async function recusarLinkagem(id: number, motivo: string): Promise<void> {
  const { error } = await supabase.rpc('recusar_linkagem', { p_id: id, p_motivo: motivo.trim() })
  if (error) throw traduzirErroLinkagem(error)
}

export async function reenviarLinkagem(id: number): Promise<void> {
  const { error } = await supabase.rpc('reenviar_linkagem', { p_id: id })
  if (error) throw traduzirErroLinkagem(error)
}

export async function statusPonte(): Promise<StatusPonte | null> {
  const { data, error } = await supabase
    .from('linkagem_ponte')
    .select('visto_em, oracle_ok, mensagem')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw traduzirErroLinkagem(error)
  return data
}

/** Resultado da consulta feita pelo app no Bravos (Oracle) para um pedido em "consultando". */
export async function registrarConsulta(
  id: number,
  r: Exclude<ResultadoConsultaBravos, { falhaConexao: true }>
): Promise<void> {
  const { error } = await supabase.rpc(
    'registrar_consulta_linkagem',
    r.ok
      ? {
          p_id: id,
          p_ok: true,
          p_origem: r.origem as never,
          p_origem_empresa: r.origemEmpresa,
          p_origem_avaliacao: r.origemAvaliacao,
          p_valor: r.valor,
          p_validade: r.validade,
          p_avisos: r.avisos,
          p_ja_linkada: r.jaLinkada ?? undefined
        }
      : { p_id: id, p_ok: false, p_motivo: r.motivo }
  )
  if (error) throw traduzirErroLinkagem(error)
}
