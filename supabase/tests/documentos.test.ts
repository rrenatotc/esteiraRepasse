// Documentos da demanda (proposta e nota movem o status), tipo de documento
// do veículo e etapas pós-nota.
import type { PGlite, Transaction } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { como, criarBanco, criarLojista, criarUsuario, criarVeiculo, idLoja } from './banco'

let db: PGlite
let repasse: string
let vendedor: string
let outroVendedor: string
let gestor: string
let lojista: string
let loja: number

const DOC_LOJISTA = '11222333000181'

beforeAll(async () => {
  db = await criarBanco()
  repasse = await criarUsuario(db, { email: 'roberta@x.com', papel: 'repasse' })
  vendedor = await criarUsuario(db, { email: 'ana@x.com', papel: 'vendedor', loja: '2.1' })
  outroVendedor = await criarUsuario(db, { email: 'rui@x.com', papel: 'vendedor', loja: '4.2' })
  gestor = await criarUsuario(db, { email: 'gestor@x.com', papel: 'gestor' })
  lojista = await criarLojista(db, DOC_LOJISTA)
  loja = await idLoja(db, '2.3')
})

interface Demanda {
  id: string
  status: string
  numero_proposta: string | null
  numero_nf: string | null
  responsavel_id: string | null
  documento_veiculo: string | null
  etapa_documento: string | null
  pasta: string | null
}

async function vender(placa: string): Promise<string> {
  const veiculo = await criarVeiculo(db, placa)
  return como(db, { uid: vendedor }, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.demandas (veiculo_id, lojista_id, loja_proposta_id, valor_venda)
       values ($1, $2, $3, '10000.00') returning id`,
      [veiculo, lojista, loja]
    )
    return rows[0].id
  })
}

async function demanda(id: string): Promise<Demanda> {
  const { rows } = await db.query<Demanda>(`select * from public.demandas where id = $1`, [id])
  return rows[0]
}

function registrar(
  tx: Transaction,
  id: string,
  tipo: string,
  numero: string | null = null,
  data: string | null = null,
  arquivo: string | null = null,
  dados: Record<string, unknown> = {}
): Promise<{ rows: { id: string; arquivo: string | null }[] }> {
  return tx.query(`select * from public.registrar_documento($1, $2, $3, $4::date, $5, $6::jsonb)`, [
    id,
    tipo,
    numero,
    data,
    arquivo,
    JSON.stringify(dados)
  ])
}

const etapa = (tx: Transaction, id: string, para: string, comentario: string | null = null): Promise<unknown> =>
  tx.query(`select public.avancar_etapa($1, $2::public.etapa_documento, $3)`, [id, para, comentario])

const tipoDoc = (tx: Transaction, id: string, tipo: string): Promise<unknown> =>
  tx.query(`select public.definir_documento_veiculo($1, $2::public.documento_veiculo)`, [id, tipo])

/** Leva a demanda até faturada pelos documentos. */
async function faturar(id: string, proposta: string, nf: string): Promise<void> {
  await como(db, { uid: repasse }, async (tx) => {
    await registrar(tx, id, 'proposta', proposta, '2026-11-09')
    await registrar(tx, id, 'nota_fiscal', nf, '2026-11-10')
  })
}

describe('proposta e nota pelo documento', () => {
  it('proposta numa demanda nova assume, emite e cria o aviso de prazo', async () => {
    const id = await vender('DOC1A11')
    await como(db, { uid: repasse }, (tx) =>
      registrar(tx, id, 'proposta', '8616', '2026-11-09', '2026-11/2.3 Sapiranga/DOC1A11 - Auto JK/Proposta 8616.pdf', {
        comprador_documento: '11.222.333/0001-81'
      })
    )
    const d = await demanda(id)
    expect(d.status).toBe('proposta_emitida')
    expect(d.numero_proposta).toBe('8616')
    expect(d.responsavel_id).toBe(repasse)
    const { rows } = await db.query(`select tipo from public.whatsapp_mensagens where demanda_id = $1`, [id])
    expect(rows).toEqual([{ tipo: 'aviso_prazo' }])
  })

  it('o mesmo PDF salvo de novo não duplica nem muda o status', async () => {
    const id = await vender('DOC2A22')
    await como(db, { uid: repasse }, async (tx) => {
      await registrar(tx, id, 'proposta', '100', '2026-11-09', 'a/Proposta 100.pdf')
      await registrar(tx, id, 'proposta', '100', '2026-11-09', 'a/Proposta 100.pdf')
    })
    const { rows } = await db.query(`select count(*)::int as n from public.demanda_documentos where demanda_id = $1`, [id])
    expect(rows[0]).toEqual({ n: 1 })
    const { rows: eventos } = await db.query(
      `select count(*)::int as n from public.demanda_eventos where demanda_id = $1 and para_status = 'proposta_emitida'`,
      [id]
    )
    expect(eventos[0]).toEqual({ n: 1 })
  })

  it('recusa outra proposta para a mesma demanda', async () => {
    const id = await vender('DOC3A33')
    await como(db, { uid: repasse }, (tx) => registrar(tx, id, 'proposta', '200', '2026-11-09'))
    await expect(como(db, { uid: repasse }, (tx) => registrar(tx, id, 'proposta', '201', '2026-11-09'))).rejects.toThrow(
      /já tem a proposta 200/
    )
  })

  it('recusa documento em nome de outro comprador, a não ser que alguém confira', async () => {
    const id = await vender('DOC4A44')
    const outro = { comprador_documento: '11.444.777/0001-61' }
    await expect(
      como(db, { uid: repasse }, (tx) => registrar(tx, id, 'proposta', '300', '2026-11-09', null, outro))
    ).rejects.toThrow(/outro comprador/)
    expect((await demanda(id)).status).toBe('nova')
    await como(db, { uid: repasse }, (tx) =>
      registrar(tx, id, 'proposta', '300', '2026-11-09', null, { ...outro, ignorar_comprador: true })
    )
    expect((await demanda(id)).status).toBe('proposta_emitida')
  })

  it('nota de verdade substitui a NF provisória "." de quem faturou à mão', async () => {
    const id = await vender('DOC5B55')
    await como(db, { uid: repasse }, async (tx) => {
      await registrar(tx, id, 'proposta', '401', '2026-11-09')
      await tx.query(
        `select public.avancar_status($1, 'faturada'::public.status_demanda, '{"numero_nf": ".", "data_emissao_nf": "2026-11-09"}'::jsonb)`,
        [id]
      )
      await registrar(tx, id, 'nota_fiscal', '230752', '2026-11-10', 'b/Nota fiscal 230752.pdf')
    })
    const d = await demanda(id)
    expect(d.status).toBe('faturada')
    expect(d.numero_nf).toBe('230752')
    // Com número de verdade já registrado, outra nota continua sendo recusada.
    await expect(
      como(db, { uid: repasse }, (tx) => registrar(tx, id, 'nota_fiscal', '999999', '2026-11-11'))
    ).rejects.toThrow(/já tem a nota 230752/)
  })

  it('nota antes da proposta é recusada', async () => {
    const id = await vender('DOC5A55')
    await expect(
      como(db, { uid: repasse }, (tx) => registrar(tx, id, 'nota_fiscal', '111501', '2026-11-10'))
    ).rejects.toThrow(/registre a proposta antes da nota/)
  })

  it('nota fatura, começa a etapa e completa veículo e lojista', async () => {
    const id = await vender('DOC6A66')
    await como(db, { uid: repasse }, async (tx) => {
      await registrar(tx, id, 'proposta', '400', '2026-11-09')
      await registrar(tx, id, 'nota_fiscal', '111501', '2026-11-10', 'b/Nota fiscal 111501.pdf', {
        comprador_documento: DOC_LOJISTA,
        renavam: '01193431449',
        chassi: '9BGJG7520LB101474',
        endereco: 'AVENIDA PRESIDENTE VARGAS 172',
        bairro: 'TAMANDARE',
        cep: '93260454',
        cidade: 'Esteio',
        uf: 'rs'
      })
    })
    const d = await demanda(id)
    expect(d.status).toBe('faturada')
    expect(d.numero_nf).toBe('111501')
    expect(d.etapa_documento).toBe('a_preparar')
    const { rows: v } = await db.query(
      `select renavam, chassi from public.veiculos where id = (select veiculo_id from public.demandas where id = $1)`,
      [id]
    )
    expect(v[0]).toEqual({ renavam: '01193431449', chassi: '9BGJG7520LB101474' })
    const { rows: l } = await db.query(`select endereco, bairro, cep, cidade, uf from public.lojistas where id = $1`, [lojista])
    expect(l[0]).toEqual({
      endereco: 'AVENIDA PRESIDENTE VARGAS 172',
      bairro: 'TAMANDARE',
      cep: '93260454',
      cidade: 'Esteio',
      uf: 'RS'
    })
  })

  it('exige número e data', async () => {
    const id = await vender('DOC7A77')
    await expect(como(db, { uid: repasse }, (tx) => registrar(tx, id, 'proposta', ' ', '2026-11-09'))).rejects.toThrow(
      /número do documento/
    )
    await expect(como(db, { uid: repasse }, (tx) => registrar(tx, id, 'proposta', '1'))).rejects.toThrow(/data de emissão/)
  })

  it('outros tipos só registram; o mesmo arquivo não entra duas vezes', async () => {
    const id = await vender('DOC8A88')
    await como(db, { uid: repasse }, async (tx) => {
      await registrar(tx, id, 'comprovante', null, null, 'c/Comprovante.pdf')
      await registrar(tx, id, 'comprovante', null, null, 'c/Comprovante.pdf')
      await registrar(tx, id, 'comprovante', null, null, 'c/Comprovante 2.pdf')
    })
    const { rows } = await db.query(`select count(*)::int as n from public.demanda_documentos where demanda_id = $1`, [id])
    expect(rows[0]).toEqual({ n: 2 })
    expect((await demanda(id)).status).toBe('nova')
  })

  it('só o repasse registra; o vendedor lê os das próprias vendas', async () => {
    const id = await vender('DOC9A99')
    await expect(como(db, { uid: vendedor }, (tx) => registrar(tx, id, 'comprovante'))).rejects.toThrow(/Apenas o repasse/)
    await expect(como(db, { uid: gestor }, (tx) => registrar(tx, id, 'comprovante'))).rejects.toThrow(/Apenas o repasse/)
    await como(db, { uid: repasse }, (tx) => registrar(tx, id, 'comprovante', null, null, 'd/Comprovante.pdf'))

    const ler = (uid: string): Promise<number> =>
      como(db, { uid }, async (tx) => {
        const { rows } = await tx.query(`select 1 from public.demanda_documentos where demanda_id = $1`, [id])
        return rows.length
      })
    expect(await ler(vendedor)).toBe(1)
    expect(await ler(gestor)).toBe(1)
    expect(await ler(outroVendedor)).toBe(0)
    await expect(
      como(db, { uid: repasse }, (tx) =>
        tx.query(`insert into public.demanda_documentos (demanda_id, tipo, autor_id) values ($1, 'outro', $2)`, [id, repasse])
      )
    ).rejects.toThrow(/permission denied/)
  })
})

describe('pasta do carro', () => {
  it('a primeira pasta definida vale; caminhos perigosos são recusados', async () => {
    const id = await vender('PAS1A11')
    const definir = (pasta: string): Promise<string> =>
      como(db, { uid: repasse }, async (tx) => {
        const { rows } = await tx.query<{ p: string }>(`select public.definir_pasta_demanda($1, $2) as p`, [id, pasta])
        return rows[0].p
      })
    expect(await definir('2026-11/2.3 Sapiranga/PAS1A11 - Auto JK')).toBe('2026-11/2.3 Sapiranga/PAS1A11 - Auto JK')
    expect(await definir('2026-12/outra')).toBe('2026-11/2.3 Sapiranga/PAS1A11 - Auto JK')
    for (const ruim of ['../fora', 'a/../../b', 'C:\\Windows', '\\\\servidor\\x', '/etc', ' ']) {
      await expect(definir(ruim)).rejects.toThrow(/inválido/)
    }
    await expect(
      como(db, { uid: vendedor }, (tx) => tx.query(`select public.definir_pasta_demanda($1, 'x')`, [id]))
    ).rejects.toThrow(/Apenas o repasse/)
  })
})

describe('tipo de documento e etapas', () => {
  it('a demanda nasce com o tipo já registrado no estoque', async () => {
    const veiculo = await criarVeiculo(db, 'TIP1A11')
    await db.query(`update public.veiculos set documento_veiculo = 'dut_verde' where id = $1`, [veiculo])
    const id = await como(db, { uid: vendedor }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.demandas (veiculo_id, lojista_id, loja_proposta_id, valor_venda)
         values ($1, $2, $3, '10000.00') returning id`,
        [veiculo, lojista, loja]
      )
      return rows[0].id
    })
    expect((await demanda(id)).documento_veiculo).toBe('dut_verde')
  })

  it('não avança etapa antes de faturar', async () => {
    const id = await vender('ETA1A11')
    await expect(como(db, { uid: repasse }, (tx) => etapa(tx, id, 'aguardando'))).rejects.toThrow(
      /ainda não foi faturada/
    )
  })

  it('fluxo da Roberta: A preparar → Aguardando → Finalizado → Entregue conclui', async () => {
    const id = await vender('ETA2A22')
    await faturar(id, '501', '901')
    await expect(como(db, { uid: repasse }, (tx) => etapa(tx, id, 'finalizado'))).rejects.toThrow(/Não dá para pular/)
    await expect(como(db, { uid: repasse }, (tx) => etapa(tx, id, 'com_lojista'))).rejects.toThrow(/não existe/)
    for (const e of ['aguardando', 'finalizado']) {
      await como(db, { uid: repasse }, (tx) => etapa(tx, id, e))
    }
    expect((await demanda(id)).status).toBe('faturada')
    await como(db, { uid: repasse }, (tx) => etapa(tx, id, 'entregue'))
    const d = await demanda(id)
    expect(d.etapa_documento).toBe('entregue')
    expect(d.status).toBe('concluida')
    await expect(como(db, { uid: repasse }, (tx) => etapa(tx, id, 'finalizado', 'erro'))).rejects.toThrow(
      /já foi entregue/
    )
  })

  it('voltar exige motivo; o papel documentos (Roberta) também move as etapas', async () => {
    const roberta = await criarUsuario(db, { email: 'roberta.doc@x.com', papel: 'documentos' })
    const id = await vender('ETA3A33')
    await faturar(id, '502', '902')
    await como(db, { uid: roberta }, async (tx) => {
      await etapa(tx, id, 'aguardando')
      await etapa(tx, id, 'finalizado')
    })
    await expect(como(db, { uid: roberta }, (tx) => etapa(tx, id, 'aguardando'))).rejects.toThrow(/motivo para voltar/)
    await como(db, { uid: roberta }, (tx) => etapa(tx, id, 'aguardando', 'DUT veio com erro'))
    expect((await demanda(id)).etapa_documento).toBe('aguardando')
  })

  it('gerar requerimento ou acordo define o tipo do carro', async () => {
    const req = await vender('TIP2B22')
    const aco = await vender('TIP3C33')
    await faturar(req, '506', '906')
    await faturar(aco, '507', '907')
    await como(db, { uid: repasse }, async (tx) => {
      await registrar(tx, req, 'requerimento', null, null, 'req.rtf')
      await registrar(tx, aco, 'acordo', null, null, 'acordo.docx')
    })
    expect((await demanda(req)).documento_veiculo).toBe('digital')
    expect((await demanda(aco)).documento_veiculo).toBe('dut_verde')
  })

  it('processo antigo sem tipo pode receber o tipo já aguardando; trocar não', async () => {
    const id = await vender('TIP4D44')
    await faturar(id, '510', '910')
    await como(db, { uid: repasse }, (tx) => etapa(tx, id, 'aguardando'))
    await como(db, { uid: repasse }, (tx) => tipoDoc(tx, id, 'dut_verde'))
    expect((await demanda(id)).documento_veiculo).toBe('dut_verde')
    await expect(como(db, { uid: repasse }, (tx) => tipoDoc(tx, id, 'digital'))).rejects.toThrow(/Volte para/)
  })

  it('ATPV-e registrada leva o carro sozinho para Finalizado', async () => {
    const id = await vender('ATP1A11')
    await faturar(id, '508', '908')
    await como(db, { uid: repasse }, (tx) => etapa(tx, id, 'aguardando'))
    await como(db, { uid: repasse }, (tx) => registrar(tx, id, 'atpv', null, null, 'atpv.pdf'))
    const d = await demanda(id)
    expect(d.etapa_documento).toBe('finalizado')
    expect(d.documento_veiculo).toBe('digital')
    expect(d.status).toBe('faturada')
    const { rows } = await db.query<{ comentario: string }>(
      `select comentario from public.demanda_etapas where demanda_id = $1 and para_etapa = 'finalizado'`,
      [id]
    )
    expect(rows[0].comentario).toMatch(/automaticamente/)
  })

  it('observação grava, aparece no histórico, limpa e some ao concluir', async () => {
    const id = await vender('OBS1A11')
    await faturar(id, '509', '909')
    const anotar = (texto: string, uid = repasse): Promise<unknown> =>
      como(db, { uid }, (tx) => tx.query(`select public.anotar_processo($1, $2)`, [id, texto]))
    await anotar('Despachante pediu nova procuração')
    let d = (await demanda(id)) as Demanda & { observacao_documento: string | null }
    expect(d.observacao_documento).toBe('Despachante pediu nova procuração')
    await expect(anotar('x', vendedor)).rejects.toThrow(/Apenas o repasse/)
    await anotar('  ')
    d = (await demanda(id)) as typeof d
    expect(d.observacao_documento).toBeNull()
    const { rows } = await db.query<{ comentario: string }>(
      `select comentario from public.demanda_etapas where demanda_id = $1 and comentario like 'Observação%' order by id`,
      [id]
    )
    expect(rows.map((r) => r.comentario)).toEqual([
      'Observação: Despachante pediu nova procuração',
      'Observação resolvida'
    ])
    await anotar('Aguardando cartório')
    await como(db, { uid: repasse }, async (tx) => {
      await etapa(tx, id, 'aguardando')
      await etapa(tx, id, 'finalizado')
      await etapa(tx, id, 'entregue')
    })
    d = (await demanda(id)) as typeof d
    expect(d.observacao_documento).toBeNull()
  })

  it('concluir pela fila encerra a etapa junto', async () => {
    const id = await vender('ETA4A44')
    await faturar(id, '503', '903')
    await como(db, { uid: repasse }, (tx) =>
      tx.query(`select public.avancar_status($1, 'concluida'::public.status_demanda)`, [id])
    )
    expect((await demanda(id)).etapa_documento).toBe('entregue')
  })

  it('só o repasse mexe em etapa e tipo; o histórico não pode ser alterado', async () => {
    const id = await vender('ETA5A55')
    await faturar(id, '504', '904')
    await expect(como(db, { uid: vendedor }, (tx) => tipoDoc(tx, id, 'digital'))).rejects.toThrow(/Apenas o repasse/)
    await expect(como(db, { uid: gestor }, (tx) => etapa(tx, id, 'aguardando'))).rejects.toThrow(
      /Apenas o repasse/
    )
    await expect(db.query(`delete from public.demanda_etapas where demanda_id = $1`, [id])).rejects.toThrow(
      /não pode ser alterado/
    )
  })

  it('a consulta pública mostra a etapa, sem nomes; a interna traz comprador e observação', async () => {
    const id = await vender('ETA6A66')
    await faturar(id, '505', '905')
    await como(db, { uid: repasse }, async (tx) => {
      await tipoDoc(tx, id, 'digital')
      await etapa(tx, id, 'aguardando')
      await tx.query(`select public.anotar_processo($1, 'Procuração com erro')`, [id])
    })
    const { rows } = await como(db, 'service_role', (tx) =>
      tx.query<{ r: { etapa: string; documento_veiculo: string; etapas: { etapa: string }[] } }>(
        `select public.consultar_placa_publica('ETA6A66') as r`
      )
    )
    expect(rows[0].r.etapa).toBe('aguardando')
    expect(rows[0].r.documento_veiculo).toBe('digital')
    expect(JSON.stringify(rows[0].r)).not.toMatch(/Auto JK|roberta|Procuração/i)

    const interna = await como(db, { uid: vendedor }, (tx) =>
      tx.query<{ r: { comprador: { documento: string }; observacao: string; etapa: string } }>(
        `select public.consultar_placa_interna('ETA6A66') as r`
      )
    )
    expect(interna.rows[0].r.comprador.documento).toBe(DOC_LOJISTA)
    expect(interna.rows[0].r.observacao).toBe('Procuração com erro')
    await expect(
      como(db, 'anon', (tx) => tx.query(`select public.consultar_placa_interna('ETA6A66')`))
    ).rejects.toThrow()
  })
})

describe('empresas e modelos', () => {
  it('o repasse completa endereço do lojista, tipo de documento do estoque e empresa da loja', async () => {
    const veiculo = await criarVeiculo(db, 'EMP1A11')
    await como(db, { uid: repasse }, async (tx) => {
      await tx.query(`update public.lojistas set endereco = 'Rua A, 1', bairro = 'Centro', cep = '93000000', pasta_documentos = 'AUTO JK' where id = $1`, [lojista])
      await tx.query(`update public.veiculos set documento_veiculo = 'digital', renavam = '123456789' where id = $1`, [veiculo])
      await tx.query(`update public.lojas set empresa_acordo_id = (select id from public.empresas_acordo limit 1) where id = $1`, [loja])
    })
    const { rows } = await db.query(`select pasta_documentos from public.lojistas where id = $1`, [lojista])
    expect(rows[0]).toEqual({ pasta_documentos: 'AUTO JK' })
    // A RLS esconde a linha do vendedor: nada é alterado.
    const r = await como(db, { uid: vendedor }, (tx) =>
      tx.query(`update public.lojistas set endereco = 'x' where id = $1 returning 1`, [lojista])
    )
    expect(r.rows).toHaveLength(0)
  })

  it('a Carburgo vem cadastrada; só o repasse edita', async () => {
    const { rows } = await db.query<{ cnpj: string }>(`select cnpj from public.empresas_acordo`)
    expect(rows).toEqual([{ cnpj: '91.667.618/0009-12' }])
    const editar = (uid: string): Promise<number> =>
      como(db, { uid }, async (tx) => {
        const r = await tx.query(`update public.modelos_documento set titulo = titulo where chave = 'acordo' returning 1`)
        return r.rows.length
      })
    expect(await editar(repasse)).toBe(1)
    expect(await editar(vendedor)).toBe(0)
    const { rows: m } = await db.query<{ texto: string }>(`select texto from public.modelos_documento where chave = 'acordo'`)
    for (const campo of ['lojista', 'documento', 'endereco', 'empresa', 'veiculo', 'placa', 'chassi', 'data']) {
      expect(m[0].texto).toContain(`{{${campo}}}`)
    }
  })
})

describe('documento antes da NF', () => {
  const preDoc = (tx: Transaction, id: string, tipo: string | null): Promise<unknown> =>
    tx.query(`select public.registrar_pre_documento($1, $2::public.documento_veiculo)`, [id, tipo])

  it('com a proposta emitida, marca o acordo; ao faturar já começa em Aguardando', async () => {
    const id = await vender('PRE1A11')
    await como(db, { uid: repasse }, (tx) => registrar(tx, id, 'proposta', 'PRE-1', '2026-12-10'))
    expect((await demanda(id)).status).toBe('proposta_emitida')
    await como(db, { uid: repasse }, (tx) => preDoc(tx, id, 'dut_verde'))
    const marcada = await demanda(id)
    expect(marcada.documento_veiculo).toBe('dut_verde')
    expect(marcada.etapa_documento).toBeNull()

    await como(db, { uid: repasse }, (tx) => registrar(tx, id, 'nota_fiscal', 'NF-PRE-1', '2026-12-11'))
    const d = await demanda(id)
    expect(d.status).toBe('faturada')
    expect(d.etapa_documento).toBe('aguardando')
    const { rows } = await db.query<{ para_etapa: string; comentario: string | null }>(
      `select para_etapa, comentario from public.demanda_etapas where demanda_id = $1 order by created_at, para_etapa`,
      [id]
    )
    expect(rows.map((r) => r.para_etapa)).toEqual(['a_preparar', 'aguardando'])
    expect(rows[1].comentario).toBe('Acordo feito antes da NF')
  })

  it('sem marcação, faturar continua em A preparar; desmarcar volta ao normal', async () => {
    const id = await vender('PRE2B22')
    await como(db, { uid: repasse }, async (tx) => {
      await registrar(tx, id, 'proposta', 'PRE-2', '2026-12-10')
      await preDoc(tx, id, 'digital')
      await preDoc(tx, id, null)
      await registrar(tx, id, 'nota_fiscal', 'NF-PRE-2', '2026-12-11')
    })
    expect((await demanda(id)).etapa_documento).toBe('a_preparar')
  })

  it('vendedor não marca; venda já faturada é recusada', async () => {
    const id = await vender('PRE3C33')
    await como(db, { uid: repasse }, (tx) => registrar(tx, id, 'proposta', 'PRE-3', '2026-12-10'))
    await expect(como(db, { uid: vendedor }, (tx) => preDoc(tx, id, 'digital'))).rejects.toThrow(/Apenas o repasse/)
    await como(db, { uid: repasse }, (tx) => registrar(tx, id, 'nota_fiscal', 'NF-PRE-3', '2026-12-11'))
    await expect(como(db, { uid: repasse }, (tx) => preDoc(tx, id, 'digital'))).rejects.toThrow(/já foi faturada/)
  })
})
