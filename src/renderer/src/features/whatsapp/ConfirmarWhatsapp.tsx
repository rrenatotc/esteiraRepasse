// Fase de conferência dos números: cada aviso de prazo espera o repasse
// confirmar (ou corrigir) o WhatsApp do lojista numa janela flutuante antes
// de sair. O número corrigido fica salvo no cadastro do lojista.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { formatarWhatsapp, mascararTelefone, normalizarWhatsapp } from '@shared/whatsapp'
import { CODIGO_DEMANDA } from '@shared/tipos'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/campo'
import { Mensagem } from '@renderer/features/vendas/componentes'
import { mensagemErro } from '@renderer/lib/erros'
import { supabase } from '@renderer/lib/supabase'

interface AvisoParaConfirmar {
  id: string
  texto: string
  lojista: { razao_social: string; nome_fantasia: string | null; whatsapp: string | null } | null
  demanda: { codigo: number; placa: string } | null
}

async function listarParaConfirmar(): Promise<AvisoParaConfirmar[]> {
  const { data, error } = await supabase
    .from('whatsapp_mensagens')
    .select(
      'id, texto, lojista:lojistas(razao_social, nome_fantasia, whatsapp), demanda:demandas(codigo, placa)'
    )
    .eq('status', 'confirmar')
    .order('created_at')
    .limit(20)
  if (error) throw error
  return data as unknown as AvisoParaConfirmar[]
}

function Item({ aviso }: { aviso: AvisoParaConfirmar }): React.JSX.Element {
  const queryClient = useQueryClient()
  const atual = aviso.lojista?.whatsapp ? formatarWhatsapp(aviso.lojista.whatsapp) : ''
  const [telefone, setTelefone] = useState(atual)
  const [verTexto, setVerTexto] = useState(false)
  const valido = normalizarWhatsapp(telefone) !== null
  const mudou = valido && normalizarWhatsapp(telefone) !== aviso.lojista?.whatsapp
  const atualizar = (): void => void queryClient.invalidateQueries({ queryKey: ['whatsapp'] })
  const confirmar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('confirmar_aviso', {
        p_mensagem: aviso.id,
        p_telefone: mudou ? telefone : undefined
      })
      if (error) throw error
    },
    onSuccess: atualizar
  })
  const cancelar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('cancelar_aviso', { p_mensagem: aviso.id })
      if (error) throw error
    },
    onSuccess: atualizar
  })
  const nome = aviso.lojista?.nome_fantasia?.trim() || aviso.lojista?.razao_social || 'Lojista'
  return (
    <li className="flex flex-col gap-2 border-t border-linha px-5 py-3.5 first:border-t-0">
      <p className="text-[13px]">
        <span className="font-semibold text-vw">{nome}</span>
        {aviso.demanda && (
          <span className="text-suave">
            {' '}
            · {aviso.demanda.placa} · {CODIGO_DEMANDA(aviso.demanda.codigo)}
          </span>
        )}
      </p>
      <label className="flex flex-col gap-1 text-[12px] font-semibold text-suave">
        WhatsApp do lojista
        <Input
          className="numeros h-9"
          value={telefone}
          onChange={(e) => setTelefone(mascararTelefone(e.target.value))}
          aria-invalid={!valido}
        />
      </label>
      {!valido && <p className="text-[12px] text-erro">Use DDD + número, ex.: (51) 98765-4321.</p>}
      {mudou && (
        <p className="text-[12px] text-alerta-parado">
          O número novo também fica salvo no cadastro do lojista.
        </p>
      )}
      <button
        className="self-start text-[12px] font-medium text-vw-acao hover:underline"
        onClick={() => setVerTexto((v) => !v)}
      >
        {verTexto ? 'Esconder a mensagem' : 'Ver a mensagem'}
      </button>
      {verTexto && (
        <p className="max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-nevoa px-3 py-2 text-[12px]">
          {aviso.texto}
        </p>
      )}
      {(confirmar.isError || cancelar.isError) && (
        <Mensagem tom="erro">{mensagemErro(confirmar.error ?? cancelar.error)}</Mensagem>
      )}
      <div className="flex justify-end gap-2">
        <Button
          variante="fantasma"
          tamanho="sm"
          onClick={() => cancelar.mutate()}
          disabled={cancelar.isPending || confirmar.isPending}
        >
          Não enviar
        </Button>
        <Button
          tamanho="sm"
          onClick={() => confirmar.mutate()}
          disabled={!valido || confirmar.isPending || cancelar.isPending}
        >
          {confirmar.isPending ? 'Enviando…' : mudou ? 'Corrigir e enviar' : 'Confirmar e enviar'}
        </Button>
      </div>
    </li>
  )
}

/** Janela no canto da tela com os avisos esperando confirmação (só repasse). */
export function ConfirmarWhatsapp({ ativo }: { ativo: boolean }): React.JSX.Element | null {
  const [minimizada, setMinimizada] = useState(false)
  const avisos = useQuery({
    queryKey: ['whatsapp', 'confirmar'],
    queryFn: listarParaConfirmar,
    enabled: ativo,
    refetchInterval: 20_000
  })
  const lista = avisos.data ?? []
  if (!ativo || lista.length === 0) return null
  return (
    <section
      aria-label="Confirmar WhatsApp dos lojistas"
      className="cartao animate-surgir fixed right-5 bottom-5 z-30 flex max-h-[70vh] w-[390px] flex-col overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,30,80,0.45)]"
    >
      <header className="flex items-center gap-2 bg-vw px-5 py-3 text-white">
        <MessageCircle className="size-4 text-vw-claro" aria-hidden />
        <p className="flex-1 text-[13px] font-semibold">
          Confirme o WhatsApp antes do aviso · <span className="numeros">{lista.length}</span>
        </p>
        <button
          className="rounded-full px-2.5 py-0.5 text-[12px] text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          onClick={() => setMinimizada((m) => !m)}
        >
          {minimizada ? 'Abrir' : 'Minimizar'}
        </button>
      </header>
      {!minimizada && (
        <ul className="min-h-0 flex-1 overflow-auto">
          {lista.map((a) => (
            <Item key={a.id} aviso={a} />
          ))}
        </ul>
      )}
    </section>
  )
}
