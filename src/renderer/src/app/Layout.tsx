import { useEffect, useState } from 'react'
import { LogOut, PanelLeftClose, PanelLeftOpen, WifiOff } from 'lucide-react'
import { Emblema } from '@renderer/components/Emblema'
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
import { itensNavegacao } from './navegacao'
import { useLinkagemNaBarra } from '@renderer/features/linkagem/useLinkagem'
import { useContadorNovas, useRealtime } from './useRealtime'

export function AvisoSemRede(): React.JSX.Element | null {
  const online = useOnline()
  if (online) return null
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-vw px-4 py-1.5 text-[12px] font-semibold text-white"
    >
      <WifiOff className="size-4" aria-hidden />
      Sem conexão com a internet. Nada será enviado até a rede voltar; o app reconecta sozinho.
    </div>
  )
}

const ROTULO_PAPEL = { vendedor: 'Vendedor', repasse: 'Repasse', documentos: 'Documentos', gestor: 'Gestor' } as const

function iniciais(nome?: string | null): string {
  const partes = (nome ?? '').trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase() || '?'
}

/** Moldura das telas logadas: barra lateral por papel + conteúdo. */
export function Layout(): React.JSX.Element {
  const { perfil, sair } = useAuth()
  const { ehAprovador, pendentes } = useLinkagemNaBarra()
  const itens = perfil ? itensNavegacao(perfil.papel, ehAprovador) : []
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
  // Barra lateral recolhível (Ctrl+B); a escolha fica lembrada neste PC.
  const [recolhida, setRecolhida] = useState(() => localStorage.getItem('barra-recolhida') === '1')
  useEffect(() => {
    localStorage.setItem('barra-recolhida', recolhida ? '1' : '0')
  }, [recolhida])
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setRecolhida((r) => !r)
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  return (
    <div className="flex h-full">
      <nav aria-label="Principal" className={cn(
          'flex shrink-0 flex-col border-r border-linha bg-superficie transition-[width] duration-200',
          recolhida ? 'w-[68px]' : 'w-[232px]'
        )}
      >
        <div className={cn('flex items-center gap-2.5 pt-5 pb-6', recolhida ? 'flex-col px-2' : 'px-5')}>
          <Emblema tamanho={32} />
          {!recolhida && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-display text-[15px] font-semibold text-vw">Esteira do Repasse</p>
              <p className="text-[11px] text-suave">Carburgo</p>
            </div>
          )}
        </div>
        <ul className={cn('flex flex-1 flex-col gap-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', recolhida ? 'px-2' : 'px-3')}>
          {itens.map(({ rota, rotulo, icone: Icone }) => {
            const contador =
              rota === '/app/mesa' ? pendentes : rota === '/app/fila' ? novas : rota === '/app/documentos' ? paraRevisar : rota === '/app/whatsapp' ? naoLidas : 0
            const corContador =
              rota === '/app/documentos' ? 'bg-alerta-parado' : rota === '/app/whatsapp' ? 'bg-ok' : 'bg-vw-acao'
            const descricao =
              rota === '/app/mesa' ? 'linkagens para aprovar' : rota === '/app/fila' ? 'demandas novas' : rota === '/app/documentos' ? 'documentos para revisar' : 'mensagens não lidas'
            return (
              <li key={rota}>
                <NavLink
                  to={rota}
                  end={rota === '/app/vendas'}
                  title={recolhida ? rotulo : undefined}
                  className={({ isActive }) =>
                    cn(
                      'relative flex h-10 items-center gap-3 rounded-xl px-3 text-[14px]',
                      recolhida && 'justify-center px-0',
                      'text-[14px] font-medium text-suave transition-colors hover:bg-nevoa hover:text-vw',
                      isActive && 'bg-vw text-white hover:bg-vw hover:text-white'
                    )
                  }
                >
                  <Icone className="size-[18px] shrink-0" strokeWidth={1.8} aria-hidden />
                  {recolhida ? <span className="sr-only">{rotulo}</span> : <span className="flex-1 truncate">{rotulo}</span>}
                  {contador > 0 && (
                    <span
                      className={cn(
                        'numeros min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold text-white',
                        corContador,
                        recolhida && 'absolute -top-0.5 right-0.5 min-w-4 px-1 text-[10px] leading-4'
                      )}
                    >
                      {contador > 99 ? '99+' : contador}
                      <span className="sr-only"> {descricao}</span>
                    </span>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
        <button
          onClick={() => setRecolhida((r) => !r)}
          className={cn(
            'mb-2 flex h-9 items-center gap-3 rounded-xl text-[13px] font-medium text-suave hover:bg-nevoa hover:text-vw',
            recolhida ? 'mx-2 justify-center' : 'mx-3 px-3'
          )}
          title={recolhida ? 'Mostrar menu (Ctrl+B)' : 'Esconder menu (Ctrl+B)'}
          aria-expanded={!recolhida}
        >
          {recolhida ? (
            <PanelLeftOpen className="size-[18px]" aria-hidden />
          ) : (
            <PanelLeftClose className="size-[18px]" aria-hidden />
          )}
          {recolhida ? <span className="sr-only">Mostrar menu</span> : <span>Esconder menu</span>}
        </button>
        <div
          className={cn(
            'mb-3 flex items-center gap-3 rounded-2xl bg-nevoa py-2.5',
            recolhida ? 'mx-2 flex-col px-1' : 'mx-3 px-3'
          )}
        >
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-full bg-vw text-[12px] font-semibold text-white"
          >
            {iniciais(perfil?.nome)}
          </span>
          <div className={cn('min-w-0 flex-1 leading-tight', recolhida && 'sr-only')}>
            <p className="truncate text-[13px] font-semibold text-vw">{perfil?.nome}</p>
            <p className="truncate text-[11px] text-suave">
              {perfil?.loja ? `${perfil.loja.codigo} ${perfil.loja.nome}` : ROTULO_PAPEL[perfil?.papel ?? 'vendedor']}
            </p>
          </div>
          <button
            onClick={() => void sair()}
            className="rounded-full p-1.5 text-suave hover:bg-white hover:text-vw"
            title="Sair"
            aria-label="Sair"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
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
