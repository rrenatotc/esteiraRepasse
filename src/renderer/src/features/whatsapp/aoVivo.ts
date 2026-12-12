import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { supabase } from '@renderer/lib/supabase'
import { listarConversas } from './api'

/** Atualiza conversas, mensagens e o contador quando algo muda no banco. */
export function useWhatsappAoVivo(ativo: boolean): void {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!ativo) return
    const canal = supabase
      .channel('whatsapp')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_mensagens' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['whatsapp'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_conversas' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['whatsapp', 'conversas'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_status' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['whatsapp', 'status'] })
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(canal)
    }
  }, [ativo, queryClient])
}

/** Total de mensagens não lidas, para o selo da navegação. */
export function useNaoLidasWhatsapp(ativo: boolean): number {
  const conversas = useQuery({
    queryKey: ['whatsapp', 'conversas'],
    queryFn: listarConversas,
    enabled: ativo,
    refetchInterval: 60_000
  })
  return (conversas.data ?? []).reduce((t, c) => t + c.nao_lidas, 0)
}
