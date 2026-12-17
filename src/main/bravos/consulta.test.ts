import { describe, expect, it } from 'vitest'
import {
  consultar,
  mensagemErro,
  placasGemeas,
  sqlSomenteLeitura,
  type Binds,
  type LinhaOrigem,
  type Leitor
} from './consulta'

const ORIGEM: LinhaOrigem = {
  EMPRESA: 2,
  AVALIACAO: 50954,
  AVALIADOR: 2658,
  DTA_AVALIACAO: '2026-12-17',
  DTA_VALIDADE: '2027-01-16',
  VENCIDA: 0,
  PLACA: 'IUX4G50',
  VEICULO: 'HB20 1.0 COMFORT 12V FLEX 4P MANUAL',
  MODELO: 'CM0000001',
  VERSAO: '1.0 COMFORT 12V FLEX',
  MARCA: 'HYUN',
  ANO_FABRICACAO: 2013,
  ANO_MODELO: 2014,
  KILOMETRAGEM: 204848,
  COR: 'VERME',
  COMBUSTIVEL: 'B',
  VAL_MERCADO: 42255,
  VAL_AVALIACAO: 28000,
  CLIENTE: 1521957,
  VENDEDOR: 3177
}

function leitorFalso(respostas: {
  origem?: LinhaOrigem
  ja?: number
  conhecido?: boolean
}): Leitor & { chamadas: { sql: string; binds: Binds }[] } {
  const chamadas: { sql: string; binds: Binds }[] = []
  return {
    chamadas,
    async executar<T>(sql: string, binds: Binds): Promise<T[]> {
      chamadas.push({ sql, binds })
      if (sql.includes('rownum = 1') && sql.includes('dta_validade >=')) {
        return (respostas.ja ? [{ AVALIACAO: respostas.ja }] : []) as T[]
      }
      if (sql.includes('select 1 existe'))
        return (respostas.conhecido ? [{ EXISTE: 1 }] : []) as T[]
      return (respostas.origem ? [respostas.origem] : []) as T[]
    }
  }
}

describe('placasGemeas', () => {
  it('antiga e Mercosul procuram as duas grafias', () => {
    expect(placasGemeas('IUX-4650')).toEqual({ p1: 'IUX4650', p2: 'IUX4G50' })
    expect(placasGemeas('iux4g50')).toEqual({ p1: 'IUX4G50', p2: 'IUX4650' })
  })
  it('placa inválida', () => {
    expect(placasGemeas('XX1')).toBeNull()
  })
})

describe('consultar', () => {
  it('acha a avaliação de origem e monta o resultado', async () => {
    const db = leitorFalso({ origem: ORIGEM })
    const r = await consultar(db, { cliente: 1521957, placa: 'IUX4G50', empresa: 3 })
    expect(r).toMatchObject({
      ok: true,
      origemEmpresa: 2,
      origemAvaliacao: 50954,
      valor: 28000,
      jaLinkada: null,
      avisos: []
    })
    expect(db.chamadas.every((c) => sqlSomenteLeitura(c.sql))).toBe(true)
  })
  it('avisa cliente diferente, desconhecido e avaliação vencida', async () => {
    const db = leitorFalso({ origem: { ...ORIGEM, VENCIDA: 1 }, conhecido: false })
    const r = await consultar(db, { cliente: 99, placa: 'IUX4G50', empresa: 3 })
    expect(r.ok && r.avisos).toEqual([
      'Avaliação vencida em 16/01/2027',
      'Cliente da avaliação de origem (1521957) é diferente do informado',
      'Cliente sem nenhuma avaliação anterior no Bravos — confira o código'
    ])
  })
  it('já linkada na empresa', async () => {
    const r = await consultar(leitorFalso({ origem: ORIGEM, ja: 51000 }), {
      cliente: 1521957,
      placa: 'IUX4G50',
      empresa: 2
    })
    expect(r.ok && r.jaLinkada).toBe(51000)
  })
  it('placa sem avaliação', async () => {
    expect(await consultar(leitorFalso({}), { cliente: 1, placa: 'ABC1234', empresa: 2 })).toEqual({
      ok: false,
      motivo: 'Placa sem avaliação no Bravos'
    })
  })
})

describe('trava somente leitura', () => {
  it('só passa SELECT puro', () => {
    expect(sqlSomenteLeitura('select 1 from dual')).toBe(true)
    expect(sqlSomenteLeitura('  -- x\n with a as (select 1 from dual) select * from a')).toBe(true)
    expect(sqlSomenteLeitura('insert into cnp.vei_avaliacao values (1)')).toBe(false)
    expect(sqlSomenteLeitura('select * from cnp.ger_numerador for update')).toBe(false)
    expect(sqlSomenteLeitura('select 1 from dual; delete from x')).toBe(false)
  })
})

describe('mensagemErro', () => {
  it('traduz os erros comuns', () => {
    expect(mensagemErro(new Error('ORA-01017: invalid username/password'))).toMatch(
      /Senha do Bravos incorreta/
    )
    expect(mensagemErro(new Error('NJS-503: connection to host failed'))).toMatch(
      /rede da Carburgo/
    )
  })
})
