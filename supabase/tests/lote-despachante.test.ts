// Lote de procurações para o despachante: mensagens na fila do WhatsApp e
// etapas avançadas juntas.
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { como, criarBanco, criarLojista, criarUsuario, criarVeiculo, idLoja } from './banco'

let db: PGlite
let repasse: string
let vendedor: string
let lojista: string
let loja: number
let proposta = 700

beforeAll(async () => {
  db = await criarBanco()
  repasse = await criarUsuario(db, { email: 'roberta@x.com', papel: 'repasse' })
  vendedor = await criarUsuario(db, { email: 'ana@x.com', papel: 'vendedor', loja: '2.1' })
  lojista = await criarLojista(db)
  loja = await idLoja(db, '2.1')
})

/** Demanda digital com o requerimento já entregue ao despachante. */
async function comRequerimentoEntregue(placa: string): Promise<string> {
  const veiculo = await criarVeiculo(db, placa)
  const id = await como(db, { uid: vendedor }, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.demandas (veiculo_id, lojista_id, loja_proposta_id, valor_venda)
       values ($1, $2, $3, '10000.00') returning id`,
      [veiculo, lojista, loja]
    )
    return rows[0].id
  })
  const n = String(proposta++)
  await como(db, { uid: repasse }, async (tx) => {
    await tx.query(`select public.registrar_documento($1, 'proposta', $2, '2026-11-09')`, [id, n])
    await tx.query(`select public.registrar_documento($1, 'nota_fiscal', $2, '2026-11-10')`, [id, n])
    await tx.query(`select public.definir_documento_veiculo($1, 'digital')`, [id])
    await tx.query(`select public.avancar_etapa($1, 'requerimento_entregue')`, [id])
  })
  return id
}

const lote = (uid: string, itens: unknown[], enviar = true): Promise<number> =>
  como(db, { uid }, async (tx) => {
    const { rows } = await tx.query<{ n: number }>(`select public.enviar_lote_procuracoes($1::jsonb, $2) as n`, [
      JSON.stringify(itens),
      enviar
    ])
    return rows[0].n
  })

const etapaDe = async (id: string): Promise<string> =>
  (await db.query<{ e: string }>(`select etapa_documento as e from public.demandas where id = $1`, [id])).rows[0].e

// 1.6.0: o fluxo único não tem mais a etapa do despachante; o lote saiu da
// tela e a função ficou sem uso.
describe.skip('enviar_lote_procuracoes', () => {
  it('sem WhatsApp do despachante, nada é enviado nem marcado', async () => {
    const id = await comRequerimentoEntregue('LOT1A11')
    await expect(lote(repasse, [{ demanda_id: id }])).rejects.toThrow(/Cadastre o WhatsApp do despachante/)
    expect(await etapaDe(id)).toBe('requerimento_entregue')
  })

  it('envia a lista e um arquivo por carro, e avança todos', async () => {
    await como(db, { uid: repasse }, (tx) =>
      tx.query(`update public.contatos_processo set nome = 'Léo', telefone = '(51) 99999-0001' where chave = 'despachante'`)
    )
    const a = await comRequerimentoEntregue('LOT2A22')
    const b = await comRequerimentoEntregue('LOT3A33')
    const total = await lote(repasse, [
      { demanda_id: a, caminho: `procuracoes/${a}/1-procuracao.pdf`, nome: 'Procuração LOT2A22.pdf' },
      { demanda_id: b }
    ])
    expect(total).toBe(2)
    expect(await etapaDe(a)).toBe('procuracao_enviada')
    expect(await etapaDe(b)).toBe('procuracao_enviada')

    const { rows } = await como(db, 'service_role', (tx) =>
      tx.query<{ whatsapp: string; texto: string; midia_caminho: string | null; midia_nome: string | null }>(
        `select whatsapp, texto, midia_caminho, midia_nome from public.whatsapp_pegar_pendentes(50)`
      )
    )
    const doLeo = rows.filter((r) => r.whatsapp === '5551999990001')
    expect(doLeo).toHaveLength(2)
    expect(doLeo[0].texto).toContain('LOT2A22 · Auto JK Ltda')
    expect(doLeo[0].texto).toContain('LOT3A33 · Auto JK Ltda (sem arquivo)')
    expect(doLeo[0].midia_caminho).toBeNull()
    expect(doLeo[1]).toMatchObject({
      texto: 'Procuração LOT2A22',
      midia_caminho: `procuracoes/${a}/1-procuracao.pdf`,
      midia_nome: 'Procuração LOT2A22.pdf'
    })
  })

  it('um processo fora da etapa derruba o lote inteiro', async () => {
    const ok = await comRequerimentoEntregue('LOT4A44')
    const adiantado = await comRequerimentoEntregue('LOT5A55')
    await como(db, { uid: repasse }, (tx) => tx.query(`select public.avancar_etapa($1, 'procuracao_enviada')`, [adiantado]))
    await expect(lote(repasse, [{ demanda_id: ok }, { demanda_id: adiantado }])).rejects.toThrow(/não está esperando a procuração/)
    expect(await etapaDe(ok)).toBe('requerimento_entregue')
  })

  it('recusa caminho de arquivo fora do padrão', async () => {
    const id = await comRequerimentoEntregue('LOT6A66')
    await expect(lote(repasse, [{ demanda_id: id, caminho: '../outro/arquivo.pdf' }])).rejects.toThrow(/inválido/)
    expect(await etapaDe(id)).toBe('requerimento_entregue')
  })

  it('só marcar: avança sem criar mensagem', async () => {
    const id = await comRequerimentoEntregue('LOT7A77')
    const antes = (await db.query<{ n: number }>(`select count(*)::int as n from public.whatsapp_mensagens`)).rows[0].n
    expect(await lote(repasse, [{ demanda_id: id }], false)).toBe(1)
    expect(await etapaDe(id)).toBe('procuracao_enviada')
    expect((await db.query<{ n: number }>(`select count(*)::int as n from public.whatsapp_mensagens`)).rows[0].n).toBe(antes)
  })

  it('só o repasse envia; lote vazio é recusado', async () => {
    const id = await comRequerimentoEntregue('LOT8A88')
    await expect(lote(vendedor, [{ demanda_id: id }])).rejects.toThrow(/Apenas o repasse/)
    await expect(lote(repasse, [])).rejects.toThrow(/Nenhum processo/)
  })
})
