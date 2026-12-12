import type { DocumentoVeiculo, EtapaDocumento } from '@shared/documentos'
import type { StatusDemanda } from '@shared/tipos'
import { FunctionRegion } from '@supabase/supabase-js'
import { supabase } from '@renderer/lib/supabase'

/** Resposta enxuta da Edge Function consulta-publica (RN10). */
export interface ResultadoConsulta {
  placa: string
  marca: string
  modelo: string
  status: StatusDemanda
  loja: { codigo: string; nome: string }
  numero_proposta: string | null
  data_emissao_proposta: string | null
  numero_nf: string | null
  data_emissao_nf: string | null
  linha_do_tempo: { status: StatusDemanda; em: string }[]
  /** Depois da nota: onde está a documentação. Ausentes em respostas antigas. */
  documento_veiculo?: DocumentoVeiculo | null
  etapa?: EtapaDocumento | null
  etapas?: { etapa: EtapaDocumento; em: string }[]
  /** Só na consulta de quem está logado. */
  etapa_desde?: string | null
  observacao?: string | null
  observacao_em?: string | null
  comprador?: {
    razao_social: string
    nome_fantasia: string | null
    documento: string
    tipo: 'cpf' | 'cnpj'
    whatsapp: string | null
  } | null
}

export type RespostaConsulta =
  | { tipo: 'encontrada'; resultado: ResultadoConsulta }
  | { tipo: 'nao-encontrada' }
  | { tipo: 'limite' }
  | { tipo: 'erro'; mensagem: string }

let installId: string | null = null

/** Consulta de quem está logado: traz também o comprador e a observação. */
export async function consultarPlacaInterna(placa: string): Promise<RespostaConsulta> {
  const { data, error } = await supabase.rpc('consultar_placa_interna', { p_placa: placa })
  if (error) {
    return {
      tipo: 'erro',
      mensagem: navigator.onLine
        ? 'Não foi possível consultar agora. Tente de novo em instantes.'
        : 'Sem conexão com a internet. Verifique a rede e tente de novo.'
    }
  }
  if (!data) return { tipo: 'nao-encontrada' }
  return { tipo: 'encontrada', resultado: data as unknown as ResultadoConsulta }
}

export async function consultarPlaca(placa: string): Promise<RespostaConsulta> {
  installId ??= (await window.esteira.app.info()).installId
  const { data, error, response } = await supabase.functions.invoke<ResultadoConsulta>(
    `consulta-publica?placa=${encodeURIComponent(placa)}`,
    // Roda na região do banco (us-east-1): evita idas e voltas entre continentes.
    { method: 'GET', headers: { 'x-install-id': installId }, region: FunctionRegion.UsEast1 }
  )
  if (!error && data) return { tipo: 'encontrada', resultado: data }
  const status = response?.status
  if (status === 404) return { tipo: 'nao-encontrada' }
  if (status === 429) return { tipo: 'limite' }
  return {
    tipo: 'erro',
    mensagem: navigator.onLine
      ? 'Não foi possível consultar agora. Tente de novo em instantes.'
      : 'Sem conexão com a internet. Verifique a rede e tente de novo.'
  }
}
