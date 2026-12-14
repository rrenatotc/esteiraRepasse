import {
  BarChart3,
  Building2,
  Car,
  ClipboardCheck,
  ClipboardList,
  Files,
  Gauge,
  Link2,
  ListChecks,
  MessageCircle,
  PlusCircle,
  Search,
  Settings,
  Sheet,
  Store,
  Users,
  type LucideIcon
} from 'lucide-react'
import type { PapelUsuario } from '@shared/tipos'

export interface ItemNav {
  rota: string
  rotulo: string
  icone: LucideIcon
}

const CONSULTAR: ItemNav = { rota: '/app/consulta', rotulo: 'Consultar', icone: Search }
const PLANILHA: ItemNav = { rota: '/app/planilha', rotulo: 'Planilha', icone: Sheet }
const FIPE: ItemNav = { rota: '/app/fipe', rotulo: 'FIPE', icone: Gauge }
const WHATSAPP: ItemNav = { rota: '/app/whatsapp', rotulo: 'WhatsApp', icone: MessageCircle }
const CONFIGURACOES: ItemNav = { rota: '/app/configuracoes', rotulo: 'Ajustes', icone: Settings }

export const NAVEGACAO: Record<PapelUsuario, ItemNav[]> = {
  vendedor: [
    { rota: '/app/vendas/nova', rotulo: 'Registrar', icone: PlusCircle },
    { rota: '/app/vendas', rotulo: 'Minhas vendas', icone: ClipboardList },
    PLANILHA,
    { rota: '/app/estoque', rotulo: 'Estoque', icone: Car },
    { rota: '/app/lojas', rotulo: 'Lojas', icone: Store },
    { rota: '/app/painel', rotulo: 'Painel', icone: BarChart3 },
    FIPE,
    CONSULTAR,
    CONFIGURACOES
  ],
  repasse: [
    { rota: '/app/fila', rotulo: 'Fila', icone: ListChecks },
    { rota: '/app/documentos', rotulo: 'Documentos', icone: Files },
    WHATSAPP,
    PLANILHA,
    { rota: '/app/estoque', rotulo: 'Estoque', icone: Car },
    { rota: '/app/lojistas', rotulo: 'Lojistas', icone: Building2 },
    { rota: '/app/usuarios', rotulo: 'Usuários', icone: Users },
    { rota: '/app/lojas', rotulo: 'Lojas', icone: Store },
    { rota: '/app/painel', rotulo: 'Painel', icone: BarChart3 },
    FIPE,
    CONSULTAR,
    CONFIGURACOES
  ],
  // Roberta: documentos depois da nota.
  documentos: [
    { rota: '/app/documentos', rotulo: 'Documentos', icone: Files },
    PLANILHA,
    { rota: '/app/lojistas', rotulo: 'Lojistas', icone: Building2 },
    { rota: '/app/painel', rotulo: 'Painel', icone: BarChart3 },
    CONSULTAR,
    CONFIGURACOES
  ],
  gestor: [
    { rota: '/app/painel', rotulo: 'Painel', icone: BarChart3 },
    { rota: '/app/fila', rotulo: 'Demandas', icone: ListChecks },
    WHATSAPP,
    PLANILHA,
    { rota: '/app/estoque', rotulo: 'Estoque', icone: Car },
    { rota: '/app/lojas', rotulo: 'Lojas', icone: Store },
    FIPE,
    CONSULTAR,
    CONFIGURACOES
  ]
}

export const INICIO: Record<PapelUsuario, string> = {
  vendedor: '/app/vendas/nova',
  repasse: '/app/fila',
  documentos: '/app/documentos',
  gestor: '/app/painel'
}

const LINKAGEM: ItemNav = { rota: '/app/linkagem', rotulo: 'Linkagem', icone: Link2 }
export const MESA_AVALIACAO: ItemNav = {
  rota: '/app/mesa',
  rotulo: 'Mesa de avaliação',
  icone: ClipboardCheck
}

/**
 * Itens da barra lateral: os do papel + Linkagem (todos, antes da Planilha) e,
 * para quem é da mesa de avaliação (eh_aprovador_linkagem), a Mesa em primeiro.
 */
export function itensNavegacao(papel: PapelUsuario, ehAprovador: boolean): ItemNav[] {
  const itens = [...NAVEGACAO[papel]]
  const antes = itens.indexOf(PLANILHA)
  itens.splice(antes >= 0 ? antes : itens.length - 1, 0, LINKAGEM)
  return ehAprovador ? [MESA_AVALIACAO, ...itens] : itens
}
