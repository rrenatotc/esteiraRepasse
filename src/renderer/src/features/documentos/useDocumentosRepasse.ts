// Enquanto o repasse está logado: observa a _Entrada e arquiva sozinho o que
// der para arquivar com certeza. O resto vai para "Revisar", com o motivo.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { ArquivoLido } from '@shared/documentos'
import { mensagemErro } from '@renderer/lib/erros'
import { supabase } from '@renderer/lib/supabase'
import { motivoDefinitivo, processarArquivo } from './api'

export const CHAVES_DOCUMENTOS = {
  status: ['documentos', 'status'] as const,
  revisar: ['documentos', 'revisar'] as const,
  processos: ['documentos', 'processos'] as const,
  antesDaNf: ['documentos', 'antes-da-nf'] as const
}

/**
 * PDFs que chegaram no grupo do WhatsApp: baixa do bucket, grava na _Entrada
 * (o observador da pasta faz o resto) e marca como processado. Imagens e
 * outros arquivos só são marcados: ficam na conversa para ver no celular.
 */
async function puxarDoGrupo(): Promise<void> {
  const { data, error } = await supabase.rpc('midias_grupo_pendentes')
  if (error || !data) return
  for (const m of data) {
    try {
      if (/\.pdf$/i.test(m.midia_caminho)) {
        const arquivo = await supabase.storage.from('whatsapp-midia').download(m.midia_caminho)
        if (arquivo.error) continue
        const bytes = new Uint8Array(await arquivo.data.arrayBuffer())
        let bin = ''
        for (let i = 0; i < bytes.length; i += 0x8000)
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        const nome =
          (m.midia_nome || 'documento.pdf').replace(/[\\/:*?"<>|]/g, ' ').trim() || 'documento.pdf'
        await window.esteira.documentos.salvarNaEntrada({
          nome: /\.pdf$/i.test(nome) ? nome : `${nome}.pdf`,
          base64: btoa(bin)
        })
      }
      await supabase.rpc('marcar_midia_processada', { p_mensagem: m.id })
    } catch {
      // Pasta da rede fora do ar: tenta de novo na próxima volta.
    }
  }
}

export function useDocumentosRepasse(ativo: boolean): void {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!ativo) return
    let vivo = true
    const emAndamento = new Set<string>()
    // Um arquivo por vez: dois PDFs da mesma venda não podem correr juntos.
    let fila: Promise<void> = Promise.resolve()

    async function tratar(lido: ArquivoLido): Promise<void> {
      if (!vivo || emAndamento.has(lido.arquivo)) return
      emAndamento.add(lido.arquivo)
      try {
        const r = await processarArquivo(lido)
        if (r.tipo === 'arquivado') {
          void window.esteira.app.notificar({
            titulo: 'Documento arquivado',
            corpo: r.resumo,
            rota: `/fila/${r.demandaId}`
          })
        } else {
          // Da _Entrada vai para o _Revisar; do _Revisar, só atualiza o motivo.
          await window.esteira.documentos.rejeitar({
            arquivo: lido.arquivo,
            motivo: r.motivo,
            origem: lido.origem
          })
        }
      } catch (erro) {
        // Falha ao mover para o _Revisar (rede caiu): o arquivo continua na _Entrada.
        void window.esteira.app.notificar({
          titulo: 'Falha ao arquivar documento',
          corpo: `${lido.arquivo}: ${mensagemErro(erro)}`,
          rota: '/documentos'
        })
      } finally {
        emAndamento.delete(lido.arquivo)
        void queryClient.invalidateQueries({ queryKey: ['fila'] })
        void queryClient.invalidateQueries({ queryKey: ['documentos'] })
      }
    }
    const enfileirar = (lido: ArquivoLido): void => {
      fila = fila.then(() => tratar(lido))
    }

    const desligar = window.esteira.documentos.onLido(enfileirar)
    void window.esteira.documentos
      .observar(true)
      .then((s) => {
        queryClient.setQueryData(CHAVES_DOCUMENTOS.status, s)
        // O que foi salvo com o app fechado.
        return s.acessivel ? window.esteira.documentos.entrada() : []
      })
      .then((pendentes) => pendentes.forEach(enfileirar))
      .catch(() => undefined)

    // ATPVs do grupo do WhatsApp: ao abrir e a cada minuto.
    let puxando = false
    const puxar = (): void => {
      if (puxando || !vivo) return
      puxando = true
      void puxarDoGrupo().finally(() => {
        puxando = false
      })
    }
    puxar()
    const timer = setInterval(puxar, 60_000)

    // Tudo o que está no _Revisar tenta de novo a cada 5 minutos (venda
    // lançada, regra nova...). Só não insiste no que precisa de uma pessoa.
    const repescar = (): void => {
      void window.esteira.documentos
        .revisar()
        .then((lidos) => lidos.filter((l) => !motivoDefinitivo(l.motivo)).forEach(enfileirar))
        .catch(() => undefined)
    }
    const timerRevisar = setInterval(repescar, 5 * 60_000)
    const primeiraRepescagem = setTimeout(repescar, 20_000)

    return () => {
      vivo = false
      clearInterval(timer)
      clearInterval(timerRevisar)
      clearTimeout(primeiraRepescagem)
      desligar()
      void window.esteira.documentos.observar(false)
    }
  }, [ativo, queryClient])
}
