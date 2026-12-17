// Consulta da placa no Bravos (só SELECT). Mesmo SQL e mesmas regras da
// ponte (linkagem/ponte/src/consulta.ts): mantenha os dois em sincronia.
import type { ResultadoConsultaBravos } from '../../shared/linkagem'
import { placaParaMercosul, placaValida, normalizarPlaca } from '../../shared/placa'

export type Binds = Record<string, string | number>

/** O que a consulta precisa do Oracle: só executar SELECT. */
export interface Leitor {
  executar<T>(sql: string, binds: Binds): Promise<T[]>
}

export interface PedidoConsulta {
  cliente: number
  placa: string
  empresa: number
}

export interface LinhaOrigem {
  EMPRESA: number
  AVALIACAO: number
  AVALIADOR: number | null
  DTA_AVALIACAO: string // YYYY-MM-DD
  DTA_VALIDADE: string
  VENCIDA: number // 1 = validade antes de hoje (pelo relógio do Oracle)
  PLACA: string
  VEICULO: string | null
  MODELO: string | null
  VERSAO: string | null
  MARCA: string | null
  ANO_FABRICACAO: number | null
  ANO_MODELO: number | null
  KILOMETRAGEM: number | null
  COR: string | null
  COMBUSTIVEL: string | null
  VAL_MERCADO: number | null
  VAL_AVALIACAO: number
  CLIENTE: number
  VENDEDOR: number | null
}

const SQL_ORIGEM = `
  select * from (
    select empresa, avaliacao, avaliador,
           to_char(dta_avaliacao, 'YYYY-MM-DD') dta_avaliacao,
           to_char(dta_validade, 'YYYY-MM-DD') dta_validade,
           case when dta_validade < trunc(sysdate) then 1 else 0 end vencida,
           placa, veiculo, modelo, versao, marca, ano_fabricacao, ano_modelo, kilometragem,
           cor, combustivel, val_mercado, val_avaliacao, cliente, vendedor
      from cnp.vei_avaliacao
     where placa in (:p1, :p2) and nvl(situacao, 'X') <> 'C'
     order by dta_avaliacao desc, avaliacao desc
  ) where rownum = 1`

const SQL_JA_LINKADA = `
  select avaliacao from (
    select avaliacao from cnp.vei_avaliacao
     where empresa = :e and placa in (:p1, :p2) and cliente = :c
       and dta_validade >= trunc(sysdate) and nvl(situacao, 'X') <> 'C'
     order by dta_avaliacao desc, avaliacao desc
  ) where rownum = 1`

const SQL_CLIENTE_CONHECIDO = `select 1 existe from cnp.vei_avaliacao where cliente = :c and rownum = 1`

/** As duas grafias da placa no Bravos: antiga (ABC1234) e Mercosul (ABC1C34). */
export function placasGemeas(placa: string): { p1: string; p2: string } | null {
  const n = normalizarPlaca(placa)
  if (!placaValida(n)) return null
  const mercosul = placaParaMercosul(n) as string
  const quinta = mercosul[4]
  const antiga = /[A-J]/.test(quinta)
    ? mercosul.slice(0, 4) + String(quinta.charCodeAt(0) - 65) + mercosul.slice(5)
    : mercosul
  return { p1: n, p2: n === mercosul ? antiga : mercosul }
}

/** Só deixa passar SELECT/WITH puro, sem FOR UPDATE e sem segundo comando. */
export function sqlSomenteLeitura(sql: string): boolean {
  const limpo = sql.replace(/--.*$/gm, '').trim()
  return (
    /^(select|with)\b/i.test(limpo) && !/\bfor\s+update\b/i.test(limpo) && !/;\s*\S/.test(limpo)
  )
}

/** Mensagem que o vendedor entende para um erro do Oracle. */
export function mensagemErro(erro: unknown): string {
  const msg = (erro as Error)?.message ?? String(erro)
  const ora = /ORA-(\d{5})/.exec(msg)?.[1]
  if (ora === '01017') return 'Senha do Bravos incorreta. Confira em Ajustes.'
  if (ora === '28000') return 'Usuário do Bravos bloqueado. Fale com a TI.'
  if (ora === '01031' || ora === '00942') return 'Usuário do Bravos sem permissão. Fale com a TI.'
  if (ora) return `O Bravos recusou a consulta (ORA-${ora}).`
  return 'Sem conexão com o Bravos. Confira se o PC está na rede da Carburgo.'
}

export function dataBr(iso: string): string {
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}

/** Snapshot mostrado à mesa de avaliação. Sem chassi, renavam nem foto. */
export function montarSnapshot(o: LinhaOrigem): Record<string, unknown> {
  return {
    veiculo: o.VEICULO,
    modelo: o.MODELO,
    versao: o.VERSAO,
    marca: o.MARCA,
    ano_fabricacao: o.ANO_FABRICACAO,
    ano_modelo: o.ANO_MODELO,
    kilometragem: o.KILOMETRAGEM,
    cor: o.COR,
    combustivel: o.COMBUSTIVEL,
    val_mercado: o.VAL_MERCADO,
    val_avaliacao: o.VAL_AVALIACAO,
    cliente_origem: o.CLIENTE,
    dta_avaliacao: o.DTA_AVALIACAO,
    dta_validade: o.DTA_VALIDADE,
    vendedor: o.VENDEDOR,
    avaliador: o.AVALIADOR,
    placa_bravos: o.PLACA
  }
}

export function montarAvisos(
  o: LinhaOrigem,
  clientePedido: number,
  clienteConhecido: boolean
): string[] {
  const avisos: string[] = []
  if (o.VENCIDA === 1) avisos.push(`Avaliação vencida em ${dataBr(o.DTA_VALIDADE)}`)
  if (Number(o.CLIENTE) !== Number(clientePedido)) {
    avisos.push(`Cliente da avaliação de origem (${o.CLIENTE}) é diferente do informado`)
  }
  if (!clienteConhecido)
    avisos.push('Cliente sem nenhuma avaliação anterior no Bravos — confira o código')
  return avisos
}

export async function consultar(
  db: Leitor,
  pedido: PedidoConsulta
): Promise<ResultadoConsultaBravos> {
  const placas = placasGemeas(pedido.placa)
  if (!placas) return { ok: false, motivo: 'Placa inválida.' }

  const [origem] = await db.executar<LinhaOrigem>(SQL_ORIGEM, placas)
  if (!origem) return { ok: false, motivo: 'Placa sem avaliação no Bravos' }

  const ja = await db.executar<{ AVALIACAO: number }>(SQL_JA_LINKADA, {
    e: pedido.empresa,
    c: pedido.cliente,
    ...placas
  })
  const conhecido =
    Number(origem.CLIENTE) === Number(pedido.cliente) ||
    (await db.executar(SQL_CLIENTE_CONHECIDO, { c: pedido.cliente })).length > 0

  return {
    ok: true,
    origem: montarSnapshot(origem),
    origemEmpresa: Number(origem.EMPRESA),
    origemAvaliacao: Number(origem.AVALIACAO),
    valor: Number(origem.VAL_AVALIACAO),
    validade: origem.DTA_VALIDADE,
    avisos: montarAvisos(origem, pedido.cliente, conhecido),
    jaLinkada: ja[0] ? Number(ja[0].AVALIACAO) : null
  }
}
