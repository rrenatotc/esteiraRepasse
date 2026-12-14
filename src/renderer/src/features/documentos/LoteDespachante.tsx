// Lote de procurações para o despachante: junta os requerimentos entregues,
// mostra o que vai e para quem, e manda tudo pelo WhatsApp com um clique.
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { formatarWhatsapp } from '@shared/whatsapp'
import { Button } from '@renderer/components/ui/button'
import { Mensagem } from '@renderer/features/vendas/componentes'
import { mensagemErro } from '@renderer/lib/erros'
import { enviarLote, listarContatos, procuracaoDoProcesso, type Processo } from './api'

export function LoteDespachante({
  processos,
  onFechar
}: {
  processos: Processo[]
  onFechar: () => void
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const prontos = processos.filter((p) => p.etapa_documento === 'requerimento_entregue')
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(prontos.map((p) => p.id)))
  const contatos = useQuery({ queryKey: ['documentos', 'contatos'], queryFn: listarContatos })
  const despachante = contatos.data?.find((c) => c.chave === 'despachante')
  const arquivos = useQueries({
    queries: prontos.map((p) => ({
      queryKey: ['documentos', 'procuracao-lote', p.id],
      queryFn: () => procuracaoDoProcesso(p.id, p.placa),
      staleTime: 60_000
    }))
  })
  const itens = prontos
    .map((p, i) => ({ demandaId: p.id, placa: p.placa, arquivo: arquivos[i]?.data ?? null, p }))
    .filter((x) => marcados.has(x.demandaId))
  const carregando = arquivos.some((a) => a.isLoading)

  const enviar = useMutation({
    mutationFn: (comWhatsapp: boolean) => enviarLote(itens, comWhatsapp),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documentos'] })
      void queryClient.invalidateQueries({ queryKey: ['fila'] })
      onFechar()
    }
  })

  const alternar = (id: string): void => {
    const novo = new Set(marcados)
    if (novo.has(id)) novo.delete(id)
    else novo.add(id)
    setMarcados(novo)
  }

  return (
    <div
      className="animate-surgir fixed inset-0 z-40 flex items-center justify-center bg-vw/45 p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Lote para o despachante"
    >
      <div className="flex max-h-full w-full max-w-[640px] flex-col overflow-hidden rounded-3xl bg-white shadow-[0_30px_80px_-20px_rgba(0,30,80,0.55)]">
        <header className="border-b border-linha px-6 py-4">
          <h2 className="font-display text-[20px] font-semibold tracking-tight text-vw">Procurações para o despachante</h2>
          <p className="text-[13px] text-grafite">
            {despachante?.whatsapp
              ? `Vai para ${despachante.nome || 'o despachante'} · ${formatarWhatsapp(despachante.whatsapp)}: uma mensagem com a lista e um arquivo por carro.`
              : 'Cadastre o WhatsApp do despachante em Ajustes para enviar. Dá para só marcar como enviado.'}
          </p>
        </header>
        <ul className="min-h-0 flex-1 divide-y divide-linha overflow-auto px-6">
          {prontos.length === 0 && (
            <li className="py-6 text-center text-grafite">
              Nenhum requerimento entregue esperando procuração.
            </li>
          )}
          {prontos.map((p, i) => {
            const a = arquivos[i]
            return (
              <li key={p.id}>
                <label className="flex items-center gap-3 py-2.5 text-[13px] text-vw">
                  <input
                    type="checkbox"
                    className="size-4 accent-vw-acao"
                    checked={marcados.has(p.id)}
                    onChange={() => alternar(p.id)}
                  />
                  <span className="tipo-placa w-20 text-vw">{p.placa}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {p.lojista?.nome_fantasia?.trim() || p.lojista?.razao_social}
                  </span>
                  <span className={a?.data ? 'text-status-faturada' : 'text-alerta-parado'}>
                    {a?.isLoading
                      ? 'procurando…'
                      : a?.data
                        ? 'procuração encontrada'
                        : 'sem arquivo'}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
        <footer className="flex flex-col gap-2 border-t border-linha px-6 py-4">
          {enviar.isError && <Mensagem tom="erro">{mensagemErro(enviar.error)}</Mensagem>}
          {itens.some((x) => !x.arquivo) && !carregando && (
            <p className="text-[13px] text-alerta-parado">
              Carros sem arquivo vão só na lista; anexe a procuração no detalhe da demanda se quiser
              enviar.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variante="fantasma" onClick={onFechar}>
              Cancelar
            </Button>
            <Button
              variante="secundario"
              onClick={() => enviar.mutate(false)}
              disabled={itens.length === 0 || enviar.isPending}
            >
              Só marcar como enviado
            </Button>
            <Button
              onClick={() => enviar.mutate(true)}
              disabled={
                itens.length === 0 || enviar.isPending || carregando || !despachante?.whatsapp
              }
            >
              {enviar.isPending ? 'Enviando…' : `Enviar ${itens.length} pelo WhatsApp`}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  )
}
