import { describe, expect, it } from 'vitest'
import { formatarWhatsapp, mascararTelefone, normalizarWhatsapp } from './whatsapp'

describe('normalizarWhatsapp (igual ao banco)', () => {
  it.each([
    ['(11) 98765-4321', '5511987654321'],
    ['+55 11 98765-4321', '5511987654321'],
    ['011 98765-4321', '5511987654321'],
    ['11 8765-4321', '5511987654321'],
    ['48 3222-1111', '554832221111'],
    ['5548 3222-1111', '554832221111'],
    ['123', null],
    ['', null],
    [null, null],
    ['(10) 98765-4321', null],
    ['11 88765-4321', null]
  ])('%s → %s', (entrada, esperado) => {
    expect(normalizarWhatsapp(entrada)).toBe(esperado)
  })
})

describe('formatação', () => {
  it('formata o número salvo', () => {
    expect(formatarWhatsapp('5511987654321')).toBe('(11) 98765-4321')
    expect(formatarWhatsapp('554832221111')).toBe('(48) 3222-1111')
  })
  it('mascara enquanto digita', () => {
    expect(mascararTelefone('11')).toBe('(11')
    expect(mascararTelefone('1198765')).toBe('(11) 9876-5')
    expect(mascararTelefone('11987654321')).toBe('(11) 98765-4321')
  })
})
