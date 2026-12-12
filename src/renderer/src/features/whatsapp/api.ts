import type { Tabela } from '@shared/tipos'
import { supabase } from '@renderer/lib/supabase'

export type Conversa = Tabela<'whatsapp_conversas'> & {
  lojista: Pick<Tabela<'lojistas'>, 'razao_social' | 'nome_fantasia'> | null
}
export type MensagemWhats = Tabela<'whatsapp_mensagens'> & { autor: { nome: string } | null }

export const ROTULO_ENVIO: Record<string, string> = {
  confirmar: 'Esperando você confirmar o WhatsApp',
  cancelada: 'Não enviado (cancelado)',
  pendente: 'Na fila para enviar',
  enviando: 'Enviando…',
  enviada: 'Enviada',
  entregue: 'Entregue',
  lida: 'Lida',
  falhou: 'Não foi enviada',
  sem_telefone: 'Lojista sem WhatsApp',
  recebida: 'Recebida'
}

export async function listarConversas(): Promise<Conversa[]> {
  const { data, error } = await supabase
    .from('whatsapp_conversas')
    .select('*, lojista:lojistas(razao_social, nome_fantasia)')
    .order('ultima_mensagem_em', { ascending: false, nullsFirst: false })
    .limit(300)
  if (error) throw error
  return data as unknown as Conversa[]
}

export async function listarMensagens(conversa: string): Promise<MensagemWhats[]> {
  const { data, error } = await supabase
    .from('whatsapp_mensagens')
    .select('*, autor:perfis(nome)')
    .eq('conversa_id', conversa)
    .order('created_at', { ascending: true })
    .limit(500)
  if (error) throw error
  return data as unknown as MensagemWhats[]
}

export async function avisosDaDemanda(demanda: string): Promise<MensagemWhats[]> {
  const { data, error } = await supabase
    .from('whatsapp_mensagens')
    .select('*, autor:perfis(nome)')
    .eq('demanda_id', demanda)
    .eq('tipo', 'aviso_prazo')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as unknown as MensagemWhats[]
}

export async function enviarWhatsapp(conversa: string, texto: string): Promise<void> {
  const { error } = await supabase.rpc('enviar_whatsapp', { p_conversa: conversa, p_texto: texto })
  if (error) throw error
}

export async function reenviarAviso(demanda: string): Promise<void> {
  const { error } = await supabase.rpc('reenviar_aviso_prazo', { p_demanda: demanda })
  if (error) throw error
}

export async function conversaDoLojista(lojista: string): Promise<string> {
  const { data, error } = await supabase.rpc('conversa_do_lojista', { p_lojista: lojista })
  if (error) throw error
  return data
}

export async function marcarLida(conversa: string): Promise<void> {
  const { error } = await supabase.rpc('marcar_conversa_lida', { p_conversa: conversa })
  if (error) throw error
}

export async function statusWhatsapp(): Promise<Tabela<'whatsapp_status'> | null> {
  const { data, error } = await supabase.from('whatsapp_status').select('*').maybeSingle()
  if (error) throw error
  return data
}

/** Apaga a conversa na Esteira e bloqueia o número (no celular nada muda). */
export async function apagarConversa(conversa: string): Promise<void> {
  const { error } = await supabase.rpc('apagar_conversa', {
    p_conversa: conversa,
    p_bloquear: true
  })
  if (error) throw error
}
