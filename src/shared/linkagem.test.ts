import { describe, expect, it } from 'vitest'
import {
  AVALIACAO_VENCIDA,
  avaliacaoVencida,
  diferencaPercentual,
  ErroLinkagem,
  formatarReais,
  lerReais,
  lojaLinkavel,
  mascararPlaca,
  numeroOuNulo,
  placaDigitada,
  ponteOnline,
  problemaNaPlaca,
  traduzirErroLinkagem,
  valorDeDigitos
} from './linkagem'

describe('placa da linkagem', () => {
  it('normaliza e corta em 7', () => {
    expect(placaDigitada('abc-1d23')).toBe('ABC1D23')
    expect(placaDigitada(' iyp 3316x')).toBe('IYP3316')
  })
  it('máscara durante a digitação', () => {
    expect(mascararPlaca('ab')).toBe('AB')
    expect(mascararPlaca('abc1')).toBe('ABC-1')
    expect(mascararPlaca('jdf4g39')).toBe('JDF-4G39')
  })
  it('explica o problema', () => {
    expect(problemaNaPlaca('JDF4')).toBe('A placa tem 7 caracteres.')
    expect(problemaNaPlaca('1DF4G39')).toBe('A placa começa com 3 letras.')
    expect(problemaNaPlaca('JDFAG39')).toBe('O 4º caractere é um número.')
    expect(problemaNaPlaca('JDF4G3A')).toBe('Os dois últimos caracteres são números.')
    expect(problemaNaPlaca('JDF4G39')).toBeNull()
    expect(problemaNaPlaca('iyp-3316')).toBeNull()
  })
})

describe('valores em reais', () => {
  it('lê formatos comuns', () => {
    expect(lerReais('R$ 98.000,50')).toBe(98000.5)
    expect(lerReais('98000')).toBe(98000)
    expect(lerReais('98.000')).toBe(98000)
    expect(lerReais('1.234,5')).toBe(1234.5)
    expect(lerReais('98000.5')).toBe(98000.5)
    expect(lerReais('1.234.567')).toBe(1234567)
  })
  it('recusa o que não é valor', () => {
    expect(lerReais('')).toBeNull()
    expect(lerReais('abc')).toBeNull()
    expect(lerReais('1,2,3')).toBeNull()
    expect(lerReais('-50')).toBeNull()
  })
  it('máscara de centavos', () => {
    expect(valorDeDigitos('9800000')).toBe(98000)
    expect(valorDeDigitos('R$ 98.000,05')).toBe(98000.05)
    expect(valorDeDigitos('')).toBe(0)
  })
  it('formata', () => {
    expect(formatarReais(98000)).toBe('R$ 98.000,00')
    expect(formatarReais(null)).toBe('—')
  })
  it('diferença percentual', () => {
    expect(diferencaPercentual(100, 85)).toBe(-15)
    expect(diferencaPercentual(0, 10)).toBe(0)
  })
  it('numeric do PostgREST', () => {
    expect(numeroOuNulo('98000.00')).toBe(98000)
    expect(numeroOuNulo(null)).toBeNull()
    expect(numeroOuNulo('x')).toBeNull()
  })
})

describe('regras', () => {
  it('avaliação vencida compara só a data', () => {
    const hoje = new Date(2026, 11, 12, 15)
    expect(avaliacaoVencida('2026-12-11', hoje)).toBe(true)
    expect(avaliacaoVencida('2026-12-12', hoje)).toBe(false)
    expect(avaliacaoVencida(null, hoje)).toBe(false)
  })
  it('ponte viva: batimento recente e Oracle ok', () => {
    const agora = Date.parse('2026-12-12T12:00:00Z')
    expect(
      ponteOnline({ visto_em: '2026-12-12T11:59:30Z', oracle_ok: true, mensagem: null }, agora)
    ).toBe(true)
    expect(
      ponteOnline({ visto_em: '2026-12-12T11:58:00Z', oracle_ok: true, mensagem: null }, agora)
    ).toBe(false)
    expect(
      ponteOnline({ visto_em: '2026-12-12T11:59:30Z', oracle_ok: false, mensagem: null }, agora)
    ).toBe(false)
    expect(ponteOnline(null, agora)).toBe(false)
  })
  it('só lojas empresa.revenda', () => {
    expect(lojaLinkavel('2.1')).toBe(true)
    expect(lojaLinkavel('CENTRAL')).toBe(false)
  })
})

describe('erros', () => {
  it('avaliação vencida tem código próprio', () => {
    const e = traduzirErroLinkagem({ code: 'P0001', message: 'AVALIACAO_VENCIDA: confirme' })
    expect(e.codigo).toBe(AVALIACAO_VENCIDA)
  })
  it('rede', () => {
    expect(traduzirErroLinkagem(new TypeError('Failed to fetch')).codigo).toBe('rede')
  })
  it('mantém a mensagem das RPCs', () => {
    expect(traduzirErroLinkagem({ code: '22023', message: 'Placa inválida.' }).message).toBe(
      'Placa inválida.'
    )
    expect(traduzirErroLinkagem({ code: '23505', message: '' }).message).toBe(
      'Já existe um pedido igual em andamento.'
    )
  })
  it('permissão genérica vira texto amigável', () => {
    expect(
      traduzirErroLinkagem({ code: '42501', message: 'permission denied for table linkagens' })
        .message
    ).toBe('Você não tem permissão para fazer isso.')
    expect(
      traduzirErroLinkagem({ code: '42501', message: 'Seu usuário não está ativo.' }).message
    ).toBe('Seu usuário não está ativo.')
  })
  it('sessão e desconhecido', () => {
    expect(traduzirErroLinkagem({ code: 'PGRST303' }).codigo).toBe('sessao')
    expect(traduzirErroLinkagem({ code: 'XX000', message: 'boom' }).message).toBe(
      'Algo deu errado. Tente de novo em instantes.'
    )
    const ja = new ErroLinkagem('x', 'y')
    expect(traduzirErroLinkagem(ja)).toBe(ja)
  })
})
