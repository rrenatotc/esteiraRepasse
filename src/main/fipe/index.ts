// FIPE direto da fonte oficial (veiculos.fipe.org.br), como o app Estoque FIPE:
// sem chave e sem cota. Respostas por mês de referência não mudam depois de
// publicadas, então ficam em cache no disco; a lista de meses nunca é cacheada.
import { app } from 'electron'
import log from 'electron-log/main'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CandidatoFipe, MesFipe, OpcaoFipe, PrecoFipe, ResultadoFipeVeiculo, VeiculoFipe } from '../../shared/fipe'
import { resolve, type Item } from './casar.js'

const OFICIAL = 'https://veiculos.fipe.org.br/api/veiculos/'
const CARRO = 1
const TEMPO_LIMITE_MS = 20_000

let cache: Record<string, unknown> | null = null
let sujo = 0
const arquivoCache = (): string => join(app.getPath('userData'), 'fipe-cache.json')

function lerCache(): Record<string, unknown> {
  if (cache) return cache
  try {
    cache = existsSync(arquivoCache()) ? JSON.parse(readFileSync(arquivoCache(), 'utf8')) : {}
  } catch {
    cache = {}
  }
  return cache!
}

export function gravarCache(): void {
  if (!sujo || !cache) return
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(arquivoCache(), JSON.stringify(cache))
    sujo = 0
  } catch (erro) {
    log.warn('Não foi possível gravar o cache da FIPE', erro)
  }
}

const esperar = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

class LimiteFipe extends Error {}

// Versão escolhida à mão para cada descrição + ano-modelo: da próxima vez a
// FIPE desse carro sai sozinha. Guarda os códigos, nunca o preço.
type Escolha = Pick<CandidatoFipe, 'marca' | 'modelo' | 'ano' | 'nome'>
let escolhas: Record<string, Escolha> | null = null
const arquivoEscolhas = (): string => join(app.getPath('userData'), 'fipe-escolhas.json')
const chaveEscolha = (descricao: string, anoModelo: number): string =>
  `${descricao.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()}::${anoModelo}`

function lerEscolhas(): Record<string, Escolha> {
  if (escolhas) return escolhas
  try {
    escolhas = existsSync(arquivoEscolhas()) ? JSON.parse(readFileSync(arquivoEscolhas(), 'utf8')) : {}
  } catch {
    escolhas = {}
  }
  return escolhas!
}

export function lembrarEscolha(descricao: string, anoModelo: number, c: Escolha): void {
  const todas = lerEscolhas()
  todas[chaveEscolha(descricao, anoModelo)] = { marca: c.marca, modelo: c.modelo, ano: c.ano, nome: c.nome }
  try {
    writeFileSync(arquivoEscolhas(), JSON.stringify(todas))
  } catch (erro) {
    log.warn('Não foi possível gravar a escolha da FIPE', erro)
  }
}

async function post<T>(endpoint: string, corpo: object): Promise<T | null> {
  for (let tentativa = 0; ; tentativa++) {
    try {
      const res = await fetch(OFICIAL + endpoint, {
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Referer: 'https://veiculos.fipe.org.br/', 'User-Agent': 'Mozilla/5.0' },
        body: JSON.stringify(corpo)
      })
      if (res.status === 429) throw new LimiteFipe('A FIPE pediu para esperar (muitas consultas seguidas).')
      if (!res.ok) throw new Error(`FIPE respondeu HTTP ${res.status}`)
      const json = (await res.json()) as T & { codigo?: unknown; erro?: unknown }
      // Sem resultado a FIPE devolve um objeto de erro em vez de lista.
      if (json && typeof json === 'object' && 'erro' in json && json.erro) return null
      return json
    } catch (erro) {
      if (tentativa >= 2) {
        throw new Error(`Não foi possível consultar a FIPE agora. ${(erro as Error).message}`, { cause: erro })
      }
      // 429: a FIPE costuma liberar em 10 a 30 s; outras falhas, nova tentativa rápida.
      await esperar(erro instanceof LimiteFipe ? [10_000, 30_000][tentativa] : [2_000, 6_000][tentativa])
    }
  }
}

/** Resposta vazia nunca vai para o cache: pode ser falha passageira. */
async function comCache<T>(chave: string, buscar: () => Promise<T | null>): Promise<T | null> {
  const c = lerCache()
  if (c[chave] !== undefined) return c[chave] as T
  const valor = await buscar()
  if (valor !== null && !(Array.isArray(valor) && valor.length === 0)) {
    c[chave] = valor
    if (++sujo >= 10) gravarCache()
  }
  return valor
}

let meses: { lista: MesFipe[]; em: number } | null = null

/** Meses de referência, do mais novo para o mais antigo. */
export async function listarMeses(): Promise<MesFipe[]> {
  if (meses && Date.now() - meses.em < 60 * 60_000) return meses.lista
  const r = await post<{ Codigo: number; Mes: string }[]>('ConsultarTabelaDeReferencia', {})
  if (!r?.length) throw new Error('Não consegui ler os meses de referência da FIPE.')
  const lista = r.map((x) => ({ codigo: x.Codigo, mes: String(x.Mes).trim() }))
  meses = { lista, em: Date.now() }
  return lista
}

const paraOpcoes = (r: { Value: string | number; Label: string }[] | null): OpcaoFipe[] =>
  (r ?? []).map((x) => ({ codigo: String(x.Value), nome: x.Label }))

export async function listarMarcas(ref: number): Promise<OpcaoFipe[]> {
  return (
    (await comCache(`marcas:${ref}`, async () =>
      paraOpcoes(await post('ConsultarMarcas', { codigoTabelaReferencia: ref, codigoTipoVeiculo: CARRO }))
    )) ?? []
  )
}

export async function listarModelos(ref: number, marca: number): Promise<OpcaoFipe[]> {
  return (
    (await comCache(`modelos:${ref}:${marca}`, async () => {
      const r = await post<{ Modelos?: { Value: number; Label: string }[] }>('ConsultarModelos', {
        codigoTipoVeiculo: CARRO,
        codigoTabelaReferencia: ref,
        codigoMarca: marca
      })
      return paraOpcoes(r?.Modelos ?? null)
    })) ?? []
  )
}

export async function listarAnos(ref: number, marca: number, modelo: number): Promise<OpcaoFipe[]> {
  return (
    (await comCache(`anos:${ref}:${marca}:${modelo}`, async () =>
      paraOpcoes(
        await post('ConsultarAnoModelo', {
          codigoTipoVeiculo: CARRO,
          codigoTabelaReferencia: ref,
          codigoMarca: marca,
          codigoModelo: modelo
        })
      )
    )) ?? []
  )
}

const valorEmReais = (texto: string): number => Number(texto.replace(/[^\d,]/g, '').replace(',', '.'))

export async function consultarPreco(ref: number, marca: number, modelo: number, ano: string): Promise<PrecoFipe | null> {
  return comCache(`preco:${ref}:${marca}:${modelo}:${ano}`, async () => {
    const [anoModelo, combustivel] = ano.split('-')
    const r = await post<{
      Valor?: string
      CodigoFipe: string
      Modelo: string
      Marca: string
      Combustivel: string
      AnoModelo: number
      MesReferencia: string
    }>('ConsultarValorComTodosParametros', {
      codigoTabelaReferencia: ref,
      codigoMarca: marca,
      codigoModelo: modelo,
      codigoTipoVeiculo: CARRO,
      anoModelo: Number(anoModelo),
      codigoTipoCombustivel: Number(combustivel),
      tipoVeiculo: 'carro',
      tipoConsulta: 'tradicional'
    })
    if (!r?.Valor) return null
    return {
      referencia: ref,
      mes: String(r.MesReferencia).trim(),
      valor: valorEmReais(r.Valor),
      codigoFipe: r.CodigoFipe,
      marca: r.Marca,
      modelo: r.Modelo,
      combustivel: r.Combustivel,
      anoModelo: r.AnoModelo
    }
  })
}

/** Preço no mês escolhido e no mês anterior a ele. */
export async function compararMeses(
  ref: number,
  marca: number,
  modelo: number,
  ano: string
): Promise<{ atual: PrecoFipe | null; anterior: PrecoFipe | null }> {
  const lista = await listarMeses()
  const i = lista.findIndex((m) => m.codigo === ref)
  const anterior = i >= 0 ? lista[i + 1] : undefined
  const [atual, ant] = await Promise.all([
    consultarPreco(ref, marca, modelo, ano),
    anterior ? consultarPreco(anterior.codigo, marca, modelo, ano).catch(() => null) : Promise.resolve(null)
  ])
  gravarCache()
  return { atual, anterior: ant }
}

/** Acha o modelo da FIPE pela descrição do veículo e devolve o preço do mês. */
export async function fipeDoVeiculo(v: VeiculoFipe): Promise<ResultadoFipeVeiculo> {
  const lista = await listarMeses()
  const ref = v.referencia ?? lista[0].codigo
  if (!v.anoModelo) return { ok: false, motivo: 'O veículo está sem ano-modelo.', referencia: ref, candidatos: [] }
  const lembrada = lerEscolhas()[chaveEscolha(v.descricao, v.anoModelo)]
  if (lembrada) {
    const precos = await compararMeses(ref, lembrada.marca, lembrada.modelo, lembrada.ano)
    if (precos.atual) return { ok: true, confianca: 'alta', referencia: ref, candidatos: [lembrada], ...precos, atual: precos.atual }
  }
  const paraItens = (o: OpcaoFipe[]): Item[] => o.map((x) => ({ code: x.codigo, name: x.nome }))
  const r = await resolve(
    { modelo: v.descricao, marca: v.marca, anoMod: v.anoModelo },
    {
      brandList: paraItens(await listarMarcas(ref)),
      modelsOf: async (marca) => paraItens(await listarModelos(ref, marca)),
      yearsOf: async (marca, modelo) => paraItens(await listarAnos(ref, marca, modelo))
    }
  )
  if (!('brandId' in r)) {
    gravarCache()
    return { ok: false, motivo: `Não achei esse carro na FIPE (${r.reason}). Escolha na consulta FIPE.`, referencia: ref, candidatos: [] }
  }
  const candidatos = r.candidatos.map((c) => ({ marca: r.brandId, modelo: c.modelId, ano: c.yearId, nome: c.nome }))
  if (!r.escolhido) {
    gravarCache()
    return { ok: false, motivo: 'Mais de uma versão serve. Escolha a certa.', referencia: ref, candidatos }
  }
  const precos = await compararMeses(ref, r.brandId, r.escolhido.modelId, r.escolhido.yearId)
  if (!precos.atual) return { ok: false, motivo: 'A FIPE não tem preço para esse ano.', referencia: ref, candidatos }
  return { ok: true, confianca: r.confianca, referencia: ref, candidatos, ...precos, atual: precos.atual }
}
