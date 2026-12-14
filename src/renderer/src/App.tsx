import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { createHashRouter, Outlet, RouterProvider, useNavigate } from 'react-router-dom'
import { AvisoAtualizacao, Novidades } from './app/Atualizacao'
import { AuthProvider } from './app/auth'
import { ErroTela } from './app/ErroTela'
import { Layout } from './app/Layout'
import { Splash } from './app/Splash'
import { IrParaInicio, Protegida } from './app/Protegida'
import { Entrar } from './features/auth/Entrar'
import { Configuracoes } from './features/configuracoes/Configuracoes'
import { ConsultaPublica } from './features/consulta/ConsultaPublica'
import { Documentos } from './features/documentos/Documentos'
import { Estoque } from './features/estoque/Estoque'
import { Fila } from './features/fila/Fila'
import { Lojas } from './features/lojas/Lojas'
import { Painel } from './features/painel/Painel'
import { Planilha } from './features/planilha/Planilha'
import { Fipe } from './features/fipe/Fipe'
import { Conversas } from './features/whatsapp/Conversas'
import { Lojistas } from './features/lojistas/Lojistas'
import { Linkagem } from './features/linkagem/Linkagem'
import { MesaAvaliacaoProtegida } from './features/linkagem/MesaAvaliacao'
import { Usuarios } from './features/usuarios/Usuarios'
import { CorrigirVenda } from './features/vendas/CorrigirVenda'
import { MinhasVendas } from './features/vendas/MinhasVendas'
import { RegistrarVenda } from './features/vendas/RegistrarVenda'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } }
})

/** Clique numa notificação do Windows abre a rota indicada pelo main. */
function Raiz(): React.JSX.Element {
  const navegar = useNavigate()
  useEffect(() => window.esteira.app.onNavegar((rota) => navegar(`/app${rota}`)), [navegar])
  return (
    <div className="flex h-full flex-col">
      <AvisoAtualizacao />
      <div className="min-h-0 flex-1">
        <Outlet />
      </div>
      <Novidades />
    </div>
  )
}

const router = createHashRouter([
  {
    element: <Raiz />,
    errorElement: <ErroTela />,
    children: [
      { path: '/', element: <ConsultaPublica /> },
      { path: '/entrar', element: <Entrar /> },
      {
        path: '/app',
        element: (
          <Protegida>
            <Layout />
          </Protegida>
        ),
        errorElement: <ErroTela />,
        children: [
          { index: true, element: <IrParaInicio /> },
          { path: 'consulta', element: <ConsultaPublica embutida /> },
          { path: 'configuracoes', element: <Configuracoes /> },
          // Linkagem: todos pedem; a mesa de avaliação (eh_aprovador_linkagem) aprova.
          { path: 'linkagem', element: <Linkagem /> },
          { path: 'mesa', element: <MesaAvaliacaoProtegida /> },
          {
            path: 'vendas/nova',
            element: (
              <Protegida papeis={['vendedor', 'repasse']}>
                <RegistrarVenda />
              </Protegida>
            )
          },
          {
            path: 'vendas',
            element: (
              <Protegida papeis={['vendedor', 'repasse']}>
                <MinhasVendas />
              </Protegida>
            )
          },
          {
            path: 'vendas/:id/corrigir',
            element: (
              <Protegida papeis={['vendedor', 'repasse']}>
                <CorrigirVenda />
              </Protegida>
            )
          },
          {
            path: 'fila/:id?',
            element: (
              <Protegida papeis={['documentos', 'repasse', 'gestor']}>
                <Fila />
              </Protegida>
            )
          },
          {
            path: 'documentos',
            element: (
              <Protegida papeis={['documentos', 'repasse']}>
                <Documentos />
              </Protegida>
            )
          },
          {
            path: 'estoque',
            element: (
              <Protegida papeis={['repasse', 'gestor', 'vendedor']}>
                <Estoque />
              </Protegida>
            )
          },
          {
            path: 'lojistas',
            element: (
              <Protegida papeis={['documentos', 'repasse']}>
                <Lojistas />
              </Protegida>
            )
          },
          {
            path: 'usuarios',
            element: (
              <Protegida papeis={['repasse']}>
                <Usuarios />
              </Protegida>
            )
          },
          {
            path: 'lojas',
            element: (
              <Protegida papeis={['repasse', 'gestor', 'vendedor']}>
                <Lojas />
              </Protegida>
            )
          },
          {
            path: 'planilha',
            element: (
              <Protegida papeis={['documentos', 'repasse', 'gestor', 'vendedor']}>
                <Planilha />
              </Protegida>
            )
          },
          {
            path: 'fipe',
            element: (
              <Protegida papeis={['repasse', 'gestor', 'vendedor']}>
                <Fipe />
              </Protegida>
            )
          },
          {
            path: 'whatsapp/:id?',
            element: (
              <Protegida papeis={['repasse', 'gestor']}>
                <Conversas />
              </Protegida>
            )
          },
          {
            path: 'painel',
            element: (
              <Protegida papeis={['documentos', 'repasse', 'gestor', 'vendedor']}>
                <Painel />
              </Protegida>
            )
          }
        ]
      }
    ]
  }
])

export default function App(): React.JSX.Element {
  // A abertura roda uma vez por abertura do app; o app já carrega por baixo.
  const [abertura, setAbertura] = useState(true)
  const fimAbertura = useCallback(() => setAbertura(false), [])
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      {abertura && <Splash aoTerminar={fimAbertura} />}
    </QueryClientProvider>
  )
}
