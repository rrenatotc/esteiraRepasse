import { WifiOff } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  CHAVES_DOCUMENTOS,
  useDocumentosRepasse
} from '@renderer/features/documentos/useDocumentosRepasse'
import { listarContatos } from '@renderer/features/documentos/api'
import { formatarWhatsapp } from '@shared/whatsapp'
import { BarraEstoque } from '@renderer/features/estoque/BarraEstoque'
import { ConfirmarWhatsapp } from '@renderer/features/whatsapp/ConfirmarWhatsapp'
import { useEstoqueRepasse } from '@renderer/features/estoque/useEstoqueRepasse'
import { useNaoLidasWhatsapp, useWhatsappAoVivo } from '@renderer/features/whatsapp/aoVivo'
import { useOnline } from '@renderer/hooks/useOnline'
import { cn } from '@renderer/lib/utils'
import { useAuth } from './auth'
import { NAVEGACAO } from './navegacao'
import { useContadorNovas, useRealtime } from './useRealtime'

export function AvisoSemRede(): React.JSX.Element | null {
  const online = useOnline()
  if (online) return null
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-alerta-parado/30 bg-[#fdf3ee] px-4 py-2 text-[13px] text-alerta-parado"
    >
      <WifiOff className="size-4" aria-hidden />
      Sem conexão com a internet. Nada será enviado até a rede voltar; o app reconecta sozinho.
    </div>
  )
}

/** Moldura das telas logadas: navegação lateral estreita por papel + conteúdo. */
export function Layout(): React.JSX.Element {
  const { perfil } = useAuth()
  const itens = perfil ? NAVEGACAO[perfil.papel] : []
  // Repasse e documentos (Roberta): os dois PCs observam a pasta e veem o Revisar.
  const repasse = perfil?.papel === 'repasse' || perfil?.papel === 'documentos'
  useEstoqueRepasse(repasse)
  useDocumentosRepasse(repasse)
  const revisar = useQuery({
    queryKey: CHAVES_DOCUMENTOS.revisar,
    queryFn: () => window.esteira.documentos.revisar(),
    enabled: repasse,
    refetchInterval: 60_000
  })
  const paraRevisar = repasse ? (revisar.data?.length ?? 0) : 0
  const contatos = useQuery({
    queryKey: ['documentos', 'contatos'],
    queryFn: listarContatos,
    enabled: repasse,
    refetchInterval: 5 * 60_000
  })
  const numeroTeste = contatos.data?.find((c) => c.chave === 'teste')?.whatsapp ?? null
  useRealtime(perfil)
  const novas = useContadorNovas(repasse)
  const veWhatsapp = perfil?.papel === 'repasse' || perfil?.papel === 'gestor'
  useWhatsappAoVivo(veWhatsapp)
  const naoLidas = useNaoLidasWhatsapp(veWhatsapp)

  return (
    <div className="flex h-full">
      <nav
        aria-label="Principal"
        className="flex w-[76px] shrink-0 flex-col items-stretch border-r border-linha bg-superficie py-3"
      >
        <div
          aria-hidden
          className="mx-auto mb-4 flex h-7 w-11 flex-col overflow-hidden rounded-[3px] border border-tinta"
        >
          <span className="h-[5px] bg-azul-placa" />
          <span className="tipo-placa flex-1 text-center text-[11px] leading-[18px]">ER</span>
        </div>
        <ul className="flex flex-1 flex-col gap-0.5">
          {itens.map(({ rota, rotulo, icone: Icone }) => (
            <li key={rota}>
              <NavLink
                to={rota}
                end={rota === '/app/vendas'}
                className={({ isActive }) =>
                  cn(
                    'relative mx-1.5 flex flex-col items-center gap-1 rounded-sm px-1 py-2 text-[11px] leading-tight text-grafite hover:bg-papel hover:text-tinta',
                    isActive &&
                      'bg-superficie-selecionada text-azul-placa hover:bg-superficie-selecionada hover:text-azul-placa'
                  )
                }
              >
                <Icone className="size-5" strokeWidth={1.75} aria-hidden />
                <span className="text-center">{rotulo}</span>
                {rota === '/app/fila' && novas > 0 && (
                  <span className="numeros absolute top-1 right-2 min-w-4 rounded-full bg-azul-placa px-1 text-center text-[10px] leading-4 font-semibold text-white">
                    {novas > 99 ? '99+' : novas}
                    <span className="sr-only"> demandas novas</span>
                  </span>
                )}
                {rota === '/app/documentos' && paraRevisar > 0 && (
                  <span className="numeros absolute top-1 right-2 min-w-4 rounded-full bg-alerta-parado px-1 text-center text-[10px] leading-4 font-semibold text-white">
                    {paraRevisar > 99 ? '99+' : paraRevisar}
                    <span className="sr-only"> documentos para revisar</span>
                  </span>
                )}
                {rota === '/app/whatsapp' && naoLidas > 0 && (
                  <span className="numeros absolute top-1 right-2 min-w-4 rounded-full bg-status-faturada px-1 text-center text-[10px] leading-4 font-semibold text-white">
                    {naoLidas > 99 ? '99+' : naoLidas}
                    <span className="sr-only"> mensagens não lidas</span>
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <AvisoSemRede />
        {numeroTeste && (
          <div
            role="status"
            className="border-b border-alerta-parado/30 bg-[#fdf3ee] px-4 py-2 text-[13px] text-alerta-parado"
          >
            Modo de teste: os avisos de prazo estão indo para {formatarWhatsapp(numeroTeste)}, não
            para os lojistas. Para desligar, apague o número em Ajustes → Contatos do processo.
          </div>
        )}
        {repasse && <BarraEstoque />}
        <main className="min-h-0 flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>
      <ConfirmarWhatsapp ativo={repasse} />
    </div>
  )
}
