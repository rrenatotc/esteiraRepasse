// Mesma regra de public.normalizar_whatsapp (migration 20261109120000_whatsapp.sql):
// 55 + DDD + número; celular antigo de 8 dígitos ganha o 9. null se inválido.
export function normalizarWhatsapp(texto: string | null | undefined): string | null {
  let d = (texto ?? '').replace(/\D/g, '').replace(/^0+/, '')
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2)
  if (d.length !== 10 && d.length !== 11) return null
  const ddd = Number(d.slice(0, 2))
  if (ddd < 11 || ddd > 99 || ddd % 10 === 0) return null
  let n = d.slice(2)
  if (n.length === 9 && n[0] !== '9') return null
  if (n.length === 8 && '6789'.includes(n[0])) n = '9' + n
  if (n.length === 8 && '01'.includes(n[0])) return null
  return `55${d.slice(0, 2)}${n}`
}

/** 5511987654321 → (11) 98765-4321 */
export function formatarWhatsapp(numero: string | null | undefined): string {
  const n = normalizarWhatsapp(numero)
  if (!n) return numero ?? ''
  const ddd = n.slice(2, 4)
  const resto = n.slice(4)
  return `(${ddd}) ${resto.slice(0, resto.length - 4)}-${resto.slice(-4)}`
}

/** Máscara enquanto digita: (11) 98765-4321 */
export function mascararTelefone(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}
