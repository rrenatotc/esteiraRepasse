// WhatsApp: número normalizado, prazo de liberação, aviso automático ao
// emitir a proposta, fila de envio do n8n e mensagens recebidas.
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { como, criarBanco, criarLojista, criarUsuario, criarVeiculo, idLoja } from './banco'

let db: PGlite
let repasse: string
let vendedor: string
let outroVendedor: string
let comFone: string
let semFone: string
let loja: number

beforeAll(async () => {
  db = await criarBanco()
  repasse = await criarUsuario(db, { email: 'renato@x.com', papel: 'repasse' })
  vendedor = await criarUsuario(db, { email: 'ana@x.com', papel: 'vendedor', loja: '2.1' })
  outroVendedor = await criarUsuario(db, { email: 'rui@x.com', papel: 'vendedor', loja: '2.1' })
  comFone = await criarLojista(db, '11222333000181', '(51) 99876-5432')
  semFone = await criarLojista(db, '11444777000161', null)
  loja = await idLoja(db, '4.2')
})

async function demanda(placa: string, lojista: string): Promise<string> {
  const veiculo = await criarVeiculo(db, placa)
  return como(db, { uid: vendedor }, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.demandas (veiculo_id, lojista_id, loja_proposta_id, valor_venda)
       values ($1, $2, $3, 50000) returning id`,
      [veiculo, lojista, loja]
    )
    return rows[0].id
  })
}

async function emitirProposta(id: string, data = '2026-11-09'): Promise<void> {
  await como(db, { uid: repasse }, async (tx) => {
    await tx.query(`select public.avancar_status($1, 'em_proposta')`, [id])
    await tx.query(`select public.avancar_status($1, 'proposta_emitida', $2::jsonb)`, [
      id,
      JSON.stringify({ numero_proposta: 'P-77', data_emissao_proposta: data })
    ])
  })
  await confirmarAvisos(id)
}

/** Fase de conferência: o repasse confirma o número e o aviso entra na fila. */
async function confirmarAvisos(id: string): Promise<void> {
  await como(db, { uid: repasse }, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `select id from public.whatsapp_mensagens where demanda_id = $1 and status = 'confirmar'`,
      [id]
    )
    for (const m of rows) await tx.query(`select public.confirmar_aviso($1)`, [m.id])
  })
}

interface Msg {
  id: string
  status: string
  tipo: string
  texto: string
  conversa_id: string | null
  wa_id: string | null
  tentativas: number
}

const mensagensDa = async (id: string): Promise<Msg[]> =>
  (
    await db.query<Msg>(
      `select * from public.whatsapp_mensagens where demanda_id = $1 order by created_at`,
      [id]
    )
  ).rows

type Pendente = { id: string; whatsapp: string; texto: string }
const pegar = (): Promise<Pendente[]> =>
  como(
    db,
    'service_role',
    async (tx) =>
      (await tx.query<Pendente>(`select * from public.whatsapp_pegar_pendentes(50)`)).rows
  )

describe('normalizar_whatsapp', () => {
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
  ])('%s → %s', async (entrada, esperado) => {
    const { rows } = await db.query<{ n: string | null }>(
      `select public.normalizar_whatsapp($1) n`,
      [entrada]
    )
    expect(rows[0].n).toBe(esperado)
  })

  it('lojistas.whatsapp acompanha o telefone', async () => {
    const { rows } = await db.query<{ whatsapp: string | null }>(
      `select whatsapp from public.lojistas where id = $1`,
      [comFone]
    )
    expect(rows[0].whatsapp).toBe('5551998765432')
  })
})

describe('aviso de prazo', () => {
  it('ao emitir a proposta: data_liberacao = emissão + 6 dias úteis e aviso pendente com a data', async () => {
    const id = await demanda('AVI1A11', comFone)
    await emitirProposta(id, '2026-11-09')
    const { rows } = await db.query<{ data_liberacao: string }>(
      `select data_liberacao::text from public.demandas where id = $1`,
      [id]
    )
    expect(rows[0].data_liberacao).toBe('2026-11-17')
    const msgs = await mensagensDa(id)
    expect(msgs).toHaveLength(1)
    expect(msgs[0]).toMatchObject({ status: 'pendente', tipo: 'aviso_prazo' })
    expect(msgs[0].texto).toContain('17/11/2026')
    expect(msgs[0].texto).not.toContain('P-77')
    expect(msgs[0].texto).toContain('AVI1A11')
    expect(msgs[0].texto).toContain('prazo de *até 6 dias úteis*')
    expect(msgs[0].texto).toContain('*R$ 50.000,00*')
    expect(msgs[0].texto).toMatch(/Ficamos no aguardo\.$/)
    // Lojista CNPJ: contrato social e CNH, nunca o pedido de CPF.
    expect(msgs[0].texto).toContain('*Contrato social* e *CNH*')
    expect(msgs[0].texto).not.toContain('comprovante de residência')
    expect(msgs[0].conversa_id).not.toBeNull()
  })

  it('lojista CPF: pede CNH e comprovante de residência', async () => {
    const cpf = await criarLojista(db, '11144477735', '(51) 99111-2222')
    const id = await demanda('AVI9A99', cpf)
    await emitirProposta(id)
    const [m] = await mensagensDa(id)
    expect(m.texto).toContain('*CNH* e *comprovante de residência*')
    expect(m.texto).not.toContain('Contrato social')
  })

  it('modo de teste: o aviso vai para o número de teste, com os dados da venda real', async () => {
    await db.query(`update public.contatos_processo set telefone = '51990008929' where chave = 'teste'`)
    try {
      const id = await demanda('AVI8A88', comFone)
      await emitirProposta(id)
      const { rows } = await db.query<{ whatsapp: string; texto: string }>(
        `select c.whatsapp, m.texto from public.whatsapp_mensagens m join public.whatsapp_conversas c on c.id = m.conversa_id where m.demanda_id = $1`,
        [id]
      )
      expect(rows[0].whatsapp).toBe('5551990008929')
      expect(rows[0].texto).toContain('AVI8A88')
    } finally {
      await db.query(`update public.contatos_processo set telefone = null where chave = 'teste'`)
    }
  })

  it('lojista sem WhatsApp: aviso fica sem_telefone; repasse reenvia depois de completar', async () => {
    const id = await demanda('AVI2A22', semFone)
    await emitirProposta(id)
    expect((await mensagensDa(id))[0]).toMatchObject({ status: 'sem_telefone', conversa_id: null })

    await como(db, { uid: vendedor }, (tx) =>
      tx.query(`select public.definir_telefone_lojista($1, '11 97777-6666')`, [semFone])
    )
    await expect(
      como(db, { uid: vendedor }, (tx) => tx.query(`select public.reenviar_aviso_prazo($1)`, [id]))
    ).rejects.toThrow('Apenas o repasse pode reenviar o aviso.')
    await como(db, { uid: repasse }, (tx) =>
      tx.query(`select public.reenviar_aviso_prazo($1)`, [id])
    )
    expect((await mensagensDa(id)).map((m) => m.status)).toEqual(['sem_telefone', 'confirmar'])
    await confirmarAvisos(id)
    expect((await mensagensDa(id)).map((m) => m.status)).toEqual(['sem_telefone', 'pendente'])
  })

  it('aviso espera confirmação; número corrigido atualiza o lojista e o destino', async () => {
    const lj = await criarLojista(db, '52998224725', '(51) 99111-0000')
    const id = await demanda('CNF1A11', lj)
    await como(db, { uid: repasse }, async (tx) => {
      await tx.query(`select public.avancar_status($1, 'em_proposta')`, [id])
      await tx.query(`select public.avancar_status($1, 'proposta_emitida', '{"numero_proposta":"1","data_emissao_proposta":"2026-11-11"}'::jsonb)`, [id])
    })
    const [m] = await mensagensDa(id)
    expect(m.status).toBe('confirmar')
    const fila = await como(db, 'service_role', async (tx) =>
      (await tx.query<{ texto: string }>(`select texto from public.whatsapp_pegar_pendentes(50)`)).rows
    )
    expect(fila.some((x) => x.texto.includes('CNF1A11'))).toBe(false)
    await expect(
      como(db, { uid: repasse }, (tx) => tx.query(`select public.confirmar_aviso($1, '123')`, [m.id]))
    ).rejects.toThrow(/WhatsApp inválido/)
    await como(db, { uid: repasse }, (tx) => tx.query(`select public.confirmar_aviso($1, '(51) 98888-7777')`, [m.id]))
    const { rows } = await db.query<{ whatsapp: string; status: string; lojista: string }>(
      `select c.whatsapp, m.status, l.whatsapp as lojista from public.whatsapp_mensagens m
       join public.whatsapp_conversas c on c.id = m.conversa_id join public.lojistas l on l.id = m.lojista_id where m.id = $1`,
      [m.id]
    )
    expect(rows[0]).toEqual({ whatsapp: '5551988887777', status: 'pendente', lojista: '5551988887777' })
  })

  it('cancelar aviso: não vai para a fila', async () => {
    const id = await demanda('CNF2A22', comFone)
    await como(db, { uid: repasse }, async (tx) => {
      await tx.query(`select public.avancar_status($1, 'em_proposta')`, [id])
      await tx.query(`select public.avancar_status($1, 'proposta_emitida', '{"numero_proposta":"2","data_emissao_proposta":"2026-11-11"}'::jsonb)`, [id])
    })
    const [m] = await mensagensDa(id)
    await como(db, { uid: repasse }, (tx) => tx.query(`select public.cancelar_aviso($1)`, [m.id]))
    expect((await mensagensDa(id))[0].status).toBe('cancelada')
  })

  it('vendedor vê os avisos da própria demanda, não os de outro vendedor', async () => {
    const id = await demanda('AVI3A33', comFone)
    await emitirProposta(id)
    const ver = (uid: string): Promise<number> =>
      como(
        db,
        { uid },
        async (tx) =>
          (await tx.query(`select 1 from public.whatsapp_mensagens where demanda_id = $1`, [id]))
            .rows.length
      )
    expect(await ver(vendedor)).toBe(1)
    expect(await ver(outroVendedor)).toBe(0)
    const conversas = await como(db, { uid: vendedor }, (tx) =>
      tx.query(`select * from public.whatsapp_conversas`)
    )
    expect(conversas.rows).toEqual([])
  })
})

describe('n8n', () => {
  it('pega pendentes, marca envio e o status nunca regride', async () => {
    const id = await demanda('NNN1A11', comFone)
    await emitirProposta(id)
    const minha = (await pegar()).find((m) => m.texto.includes('NNN1A11'))!
    expect(minha.whatsapp).toBe('5551998765432')
    expect((await pegar()).find((m) => m.id === minha.id)).toBeUndefined()

    await como(db, 'service_role', async (tx) => {
      await tx.query(`select public.whatsapp_resultado_envio($1, true, 'WA-1')`, [minha.id])
      await tx.query(`select public.whatsapp_atualizar_status('WA-1', 'lida')`)
      await tx.query(`select public.whatsapp_atualizar_status('WA-1', 'entregue')`)
    })
    expect((await mensagensDa(id))[0]).toMatchObject({ status: 'lida', wa_id: 'WA-1' })
  })

  it('falha volta para a fila e, na 3ª, vira falhou', async () => {
    const id = await demanda('NNN2A22', comFone)
    await emitirProposta(id)
    for (let i = 0; i < 3; i++) {
      const m = (await pegar()).find((x) => x.texto.includes('NNN2A22'))!
      await como(db, 'service_role', (tx) =>
        tx.query(`select public.whatsapp_resultado_envio($1, false, null, 'sem WhatsApp')`, [m.id])
      )
    }
    expect((await mensagensDa(id))[0]).toMatchObject({ status: 'falhou', tentativas: 3 })
  })

  it('recebe mensagem uma vez só, liga ao lojista e conta não lidas', async () => {
    const receber = (wa: string): Promise<unknown> =>
      como(db, 'service_role', (tx) =>
        tx.query(`select public.whatsapp_receber($1, 'Oi, tudo certo?', $2, 'JK Veículos')`, [
          '5551998765432',
          wa
        ])
      )
    await receber('IN-1')
    await receber('IN-1')
    const antes = await db.query<{
      id: string
      nao_lidas: number
      lojista_id: string
      ultima_mensagem: string
    }>(
      `select id, nao_lidas, lojista_id, ultima_mensagem from public.whatsapp_conversas where whatsapp = $1`,
      ['5551998765432']
    )
    expect(antes.rows[0]).toMatchObject({
      nao_lidas: 1,
      lojista_id: comFone,
      ultima_mensagem: 'Oi, tudo certo?'
    })
    const conversa = antes.rows[0].id

    await como(db, { uid: repasse }, async (tx) => {
      await tx.query(`select public.marcar_conversa_lida($1)`, [conversa])
      await tx.query(`select public.enviar_whatsapp($1, 'Tudo certo!')`, [conversa])
    })
    const depois = await db.query<{ nao_lidas: number; ultima_mensagem: string }>(
      `select nao_lidas, ultima_mensagem from public.whatsapp_conversas where id = $1`,
      [conversa]
    )
    expect(depois.rows[0]).toEqual({ nao_lidas: 0, ultima_mensagem: 'Tudo certo!' })
    await expect(
      como(db, { uid: vendedor }, (tx) =>
        tx.query(`select public.enviar_whatsapp($1, 'oi')`, [conversa])
      )
    ).rejects.toThrow('Apenas repasse e gestor')
  })

  it('mensagem digitada no celular entra como saída, sem contar como não lida', async () => {
    await como(db, 'service_role', (tx) =>
      tx.query(`select public.whatsapp_receber($1, 'Mandei pelo celular', 'CEL-1', null, 'texto', null, true)`, [
        '5551998765432'
      ])
    )
    const { rows } = await db.query<{ direcao: string; status: string; nao_lidas: number }>(
      `select m.direcao, m.status, c.nao_lidas from public.whatsapp_mensagens m
       join public.whatsapp_conversas c on c.id = m.conversa_id where m.wa_id = 'CEL-1'`
    )
    expect(rows[0]).toEqual({ direcao: 'saida', status: 'enviada', nao_lidas: 0 })
  })

  it('usuários do app não chamam as funções do n8n', async () => {
    await expect(
      como(db, { uid: repasse }, (tx) =>
        tx.query(`select * from public.whatsapp_pegar_pendentes(1)`)
      )
    ).rejects.toThrow(/permission denied/)
  })
})

describe('apagar e bloquear conversa', () => {
  it('apaga a conversa e ignora novas mensagens do número', async () => {
    const receber = (wa: string): Promise<string | null> =>
      como(db, 'service_role', async (tx) => {
        const { rows } = await tx.query<{ id: string | null }>(
          `select public.whatsapp_receber('5551977776666', 'oi', $1, 'Fulana') as id`,
          [wa]
        )
        return rows[0].id
      })
    expect(await receber('BLQ-1')).not.toBeNull()
    const { rows } = await db.query<{ id: string }>(`select id from public.whatsapp_conversas where whatsapp = '5551977776666'`)
    await expect(
      como(db, { uid: vendedor }, (tx) => tx.query(`select public.apagar_conversa($1)`, [rows[0].id]))
    ).rejects.toThrow(/Apenas o repasse/)
    await como(db, { uid: repasse }, (tx) => tx.query(`select public.apagar_conversa($1)`, [rows[0].id]))
    expect((await db.query(`select 1 from public.whatsapp_conversas where whatsapp = '5551977776666'`)).rows).toHaveLength(0)
    expect(await receber('BLQ-2')).toBeNull()
    expect((await db.query(`select 1 from public.whatsapp_conversas where whatsapp = '5551977776666'`)).rows).toHaveLength(0)
  })
})
