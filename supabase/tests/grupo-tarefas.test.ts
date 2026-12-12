// Grupo "Tarefas": mensagens com autor, PDFs pendentes e ATPV avançando a etapa.
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { como, criarBanco, criarLojista, criarUsuario, criarVeiculo, idLoja } from './banco'

let db: PGlite
let repasse: string
let vendedor: string
let lojista: string
let loja: number
const GRUPO = '120363408697619466@g.us'

beforeAll(async () => {
  db = await criarBanco()
  repasse = await criarUsuario(db, { email: 'renato@x.com', papel: 'repasse' })
  vendedor = await criarUsuario(db, { email: 'ana@x.com', papel: 'vendedor', loja: '2.1' })
  lojista = await criarLojista(db)
  loja = await idLoja(db, '2.1')
})

const receber = (wa: string, midia: string | null = null): Promise<string | null> =>
  como(db, 'service_role', async (tx) => {
    const { rows } = await tx.query<{ id: string | null }>(
      `select public.whatsapp_receber_grupo($1, 'Tarefas 📌', 'Léo', $2, $3, $4, null, $5, $6) as id`,
      [GRUPO, midia ? '[documento] ATPV.pdf' : 'bom dia', wa, midia ? 'midia' : 'texto', midia, midia ? 'ATPV.pdf' : null]
    )
    return rows[0].id
  })

describe('grupo Tarefas', () => {
  it('grava mensagens do grupo com autor, sem duplicar', async () => {
    expect(await receber('G1')).not.toBeNull()
    expect(await receber('G1')).toBeNull()
    const { rows } = await db.query<{ grupo: boolean; nome: string; autor_nome: string }>(
      `select c.grupo, c.nome, m.autor_nome from public.whatsapp_mensagens m join public.whatsapp_conversas c on c.id = m.conversa_id where m.wa_id = 'G1'`
    )
    expect(rows[0]).toEqual({ grupo: true, nome: 'Tarefas 📌', autor_nome: 'Léo' })
  })

  it('o repasse vê os PDFs pendentes e marca como processados', async () => {
    await receber('G2', 'grupo/G2/ATPV.pdf')
    const pendentes = (): Promise<string[]> =>
      como(db, { uid: repasse }, async (tx) => {
        const { rows } = await tx.query<{ midia_caminho: string }>(`select midia_caminho from public.midias_grupo_pendentes()`)
        return rows.map((r) => r.midia_caminho)
      })
    expect(await pendentes()).toEqual(['grupo/G2/ATPV.pdf'])
    const vend = await como(db, { uid: vendedor }, async (tx) => (await tx.query(`select * from public.midias_grupo_pendentes()`)).rows)
    expect(vend).toHaveLength(0)
    const { rows } = await db.query<{ id: string }>(`select id from public.whatsapp_mensagens where wa_id = 'G2'`)
    await como(db, { uid: repasse }, (tx) => tx.query(`select public.marcar_midia_processada($1)`, [rows[0].id]))
    expect(await pendentes()).toEqual([])
  })

  it('ATPV registrada leva o processo para Finalizado (fluxo da Roberta 1.8.0)', async () => {
    const veiculo = await criarVeiculo(db, 'TAR1A11')
    const id = await como(db, { uid: vendedor }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.demandas (veiculo_id, lojista_id, loja_proposta_id, valor_venda) values ($1, $2, $3, '10000.00') returning id`,
        [veiculo, lojista, loja]
      )
      return rows[0].id
    })
    await como(db, { uid: repasse }, async (tx) => {
      await tx.query(`select public.registrar_documento($1, 'proposta', '901', '2026-11-09')`, [id])
      await tx.query(`select public.registrar_documento($1, 'nota_fiscal', '901', '2026-11-10')`, [id])
      await tx.query(`select public.definir_documento_veiculo($1, 'digital')`, [id])
      await tx.query(`select public.registrar_documento($1, 'atpv', null, null, 'x/ATPV.pdf')`, [id])
    })
    const { rows } = await db.query<{ e: string }>(`select etapa_documento as e from public.demandas where id = $1`, [id])
    expect(rows[0].e).toBe('finalizado')
  })
})
