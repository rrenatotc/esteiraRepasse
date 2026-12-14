// Linkagem: máquina de estados, permissões, duplicidade e auditoria.
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { como, criarBanco, criarUsuario, type Quem } from './banco'

let db: PGlite
let vendedor: string
let outroVendedor: string
let john: string
let inativo: string

interface Linha {
  id: number
  status: string
  empresa: number
  revenda: number
  placa: string
  valor_aprovado: string | null
  avaliacao_bravos: number | null
  tentativas: number
  motivo: string | null
}

const CAMPOS = 'id, status, empresa, revenda, placa, valor_aprovado::text, avaliacao_bravos, tentativas, motivo'

async function rpc(quem: Quem, sql: string, params: unknown[] = []): Promise<Linha> {
  return como(db, quem, async (tx) => (await tx.query<Linha>(sql, params)).rows[0])
}

const solicitar = (uid: string, cliente: number, placa: string, loja: string): Promise<Linha> =>
  rpc({ uid }, `select ${CAMPOS} from public.solicitar_linkagem($1, $2, $3)`, [cliente, placa, loja])

const consultaOk = (id: number, validade = '2099-01-01'): Promise<Linha> =>
  rpc(
    'service_role',
    `select ${CAMPOS} from public.ponte_resultado_consulta($1, true, '{"veiculo":"T-CROSS"}'::jsonb, 6::smallint, 50765, 98000, $2::date, array['aviso'])`,
    [id, validade]
  )

const aprovar = (uid: string, id: number, valor: number, vencida = false): Promise<Linha> =>
  rpc({ uid }, `select ${CAMPOS} from public.aprovar_linkagem($1, $2, $3)`, [id, valor, vencida])

async function pegar(status: string): Promise<Linha[]> {
  return como(db, 'service_role', async (tx) =>
    (await tx.query<Linha>(`select ${CAMPOS} from public.ponte_pegar($1::public.status_linkagem, 10)`, [status])).rows
  )
}

beforeAll(async () => {
  db = await criarBanco()
  vendedor = await criarUsuario(db, { email: 'ana@x.com', papel: 'vendedor', loja: '2.1' })
  outroVendedor = await criarUsuario(db, { email: 'bia@x.com', papel: 'vendedor', loja: '2.2' })
  john = await criarUsuario(db, { email: 'john@x.com', papel: 'vendedor', loja: '2.1' })
  inativo = await criarUsuario(db, { email: 'saiu@x.com', papel: 'vendedor', ativo: false })
  await db.query(`insert into public.linkagem_aprovadores (user_id, usuario_bravos) values ($1, 2948)`, [john])
})

describe('solicitar_linkagem', () => {
  it('cria o pedido com empresa e revenda tiradas do código da loja', async () => {
    const l = await solicitar(vendedor, 1520916, 'jdf-4g39', '2.3')
    expect(l).toMatchObject({ status: 'consultando', empresa: 2, revenda: 3, placa: 'JDF4G39' })
    const { rows } = await db.query<{ solicitante_nome: string }>(
      `select solicitante_nome from public.linkagens where id = $1`, [l.id])
    expect(rows[0].solicitante_nome).toBe('ana')
  })

  it('aceita a loja nova 7.1 HUWU', async () => {
    const l = await solicitar(vendedor, 1520916, 'JDF4G39', '7.1')
    expect(l).toMatchObject({ empresa: 7, revenda: 1 })
  })

  it('bloqueia pedido repetido (mesmo cliente, placa e loja)', async () => {
    await expect(solicitar(vendedor, 1520916, 'JDF4G39', '2.3')).rejects.toThrow(/Já existe a linkagem/)
  })

  it('valida placa, cliente e loja', async () => {
    await expect(solicitar(vendedor, 1, 'AB12', '2.1')).rejects.toThrow(/Placa inválida/)
    await expect(solicitar(vendedor, 0, 'IVO1469', '2.1')).rejects.toThrow(/cliente inválido/)
    await expect(solicitar(vendedor, 5, 'IVO1469', '9.9')).rejects.toThrow(/Loja inválida/)
  })

  it('usuário inativo não pede', async () => {
    await expect(solicitar(inativo, 5, 'IVO1469', '2.1')).rejects.toThrow(/não está ativo/)
  })

  it('vendedor não grava direto na tabela', async () => {
    await expect(
      como(db, { uid: vendedor }, (tx) => tx.query(`update public.linkagens set status = 'linkada'`))
    ).rejects.toThrow(/permission denied/)
  })
})

describe('fluxo completo', () => {
  it('consulta → aprovação com valor editado → gravação → linkada, com auditoria', async () => {
    const l = await solicitar(vendedor, 777, 'IVO1469', '2.1')
    expect((await pegar('consultando')).map((x) => x.id)).toContain(l.id)

    expect((await consultaOk(l.id)).status).toBe('aguardando_aprovacao')

    const a = await aprovar(john, l.id, 95500)
    expect(a).toMatchObject({ status: 'aprovada', valor_aprovado: '95500.00' })

    const pegos = await pegar('aprovada')
    expect(pegos.find((x) => x.id === l.id)).toMatchObject({ status: 'gravando', tentativas: 1 })
    // Já está gravando: outra chamada não pega de novo.
    expect((await pegar('aprovada')).find((x) => x.id === l.id)).toBeUndefined()

    const fim = await rpc('service_role', `select ${CAMPOS} from public.ponte_resultado_gravacao($1, true, 50769)`, [l.id])
    expect(fim).toMatchObject({ status: 'linkada', avaliacao_bravos: 50769 })

    const { rows } = await db.query<{ tipo: string }>(
      `select tipo from public.linkagem_eventos where linkagem_id = $1 order by id`,
      [l.id]
    )
    expect(rows.map((r) => r.tipo)).toEqual(['solicitada', 'consultada', 'aprovada', 'linkada'])
  })

  it('placa já linkada naquela loja vira linkada sem passar pelo John', async () => {
    const l = await solicitar(vendedor, 778, 'IVO1469', '2.1')
    const r = await rpc(
      'service_role',
      `select ${CAMPOS} from public.ponte_resultado_consulta($1, true, null, 2::smallint, 50010, 28000, null, '{}', null, 50010)`,
      [l.id]
    )
    expect(r).toMatchObject({ status: 'linkada', avaliacao_bravos: 50010 })
  })

  it('placa sem avaliação vira erro com motivo; cancelar libera novo pedido', async () => {
    const l = await solicitar(outroVendedor, 900, 'AAA1A11', '2.2')
    const r = await rpc(
      'service_role',
      `select ${CAMPOS} from public.ponte_resultado_consulta($1, false, p_motivo => 'Placa sem avaliação no Bravos')`,
      [l.id]
    )
    expect(r).toMatchObject({ status: 'erro', motivo: 'Placa sem avaliação no Bravos' })
    await rpc({ uid: outroVendedor }, `select ${CAMPOS} from public.cancelar_linkagem($1)`, [l.id])
    expect((await solicitar(outroVendedor, 900, 'AAA1A11', '2.2')).status).toBe('consultando')
  })
})

describe('aprovação', () => {
  it('só o aprovador aprova, e não aprova duas vezes', async () => {
    const l = await solicitar(vendedor, 801, 'IZE5G58', '2.4')
    await consultaOk(l.id)
    await expect(aprovar(vendedor, l.id, 1000)).rejects.toThrow(/Só o aprovador/)
    await aprovar(john, l.id, 42000)
    await expect(aprovar(john, l.id, 43000)).rejects.toThrow(/já foi decidida/)
  })

  it('valor inválido é recusado', async () => {
    const l = await solicitar(vendedor, 802, 'IZE5G58', '2.4')
    await consultaOk(l.id)
    await expect(aprovar(john, l.id, 0)).rejects.toThrow(/Valor inválido/)
    await expect(aprovar(john, l.id, 9_000_000)).rejects.toThrow(/Valor inválido/)
  })

  it('avaliação vencida exige confirmação explícita', async () => {
    const l = await solicitar(vendedor, 803, 'IZE5G58', '2.4')
    await consultaOk(l.id, '2000-01-01')
    await expect(aprovar(john, l.id, 42000)).rejects.toThrow(/AVALIACAO_VENCIDA/)
    expect((await aprovar(john, l.id, 42000, true)).status).toBe('aprovada')
  })

  it('recusa exige motivo', async () => {
    const l = await solicitar(vendedor, 804, 'IZE5G58', '2.4')
    await consultaOk(l.id)
    await expect(rpc({ uid: john }, `select ${CAMPOS} from public.recusar_linkagem($1, '  ')`, [l.id])).rejects.toThrow(
      /motivo/
    )
    const r = await rpc({ uid: john }, `select ${CAMPOS} from public.recusar_linkagem($1, 'Carro já vendido')`, [l.id])
    expect(r).toMatchObject({ status: 'recusada', motivo: 'Carro já vendido' })
  })
})

describe('falhas na gravação', () => {
  it('falha passageira volta para a fila; definitiva vira erro; reenviar recomeça', async () => {
    const l = await solicitar(vendedor, 805, 'TQU1G11', '6.1')
    await consultaOk(l.id)
    await aprovar(john, l.id, 87000)
    await pegar('aprovada')

    const passageira = await rpc(
      'service_role',
      `select ${CAMPOS} from public.ponte_resultado_gravacao($1, false, null, 'Oracle fora do ar')`,
      [l.id]
    )
    expect(passageira.status).toBe('aprovada')

    await pegar('aprovada')
    const definitiva = await rpc(
      'service_role',
      `select ${CAMPOS} from public.ponte_resultado_gravacao($1, false, null, 'Código de cliente não existe no Bravos', true)`,
      [l.id]
    )
    expect(definitiva).toMatchObject({ status: 'erro', motivo: 'Código de cliente não existe no Bravos' })

    const reenviada = await rpc({ uid: john }, `select ${CAMPOS} from public.reenviar_linkagem($1)`, [l.id])
    expect(reenviada).toMatchObject({ status: 'aprovada', tentativas: 0 })
  })

  it('gravando parado há mais de 2 minutos é pego de novo', async () => {
    const l = await solicitar(vendedor, 806, 'TQU1G11', '5.1')
    await consultaOk(l.id)
    await aprovar(john, l.id, 87000)
    await pegar('aprovada')
    await db.exec(
      `alter table public.linkagens disable trigger trg_linkagens_updated_at;
       update public.linkagens set updated_at = now() - interval '5 minutes' where id = ${l.id};
       alter table public.linkagens enable trigger trg_linkagens_updated_at;`
    )
    expect((await pegar('aprovada')).find((x) => x.id === l.id)).toMatchObject({ tentativas: 2 })
  })
})

describe('visibilidade', () => {
  it('vendedor vê só os seus; aprovador vê todos', async () => {
    const ver = (uid: string): Promise<number[]> =>
      como(db, { uid }, async (tx) =>
        (await tx.query<{ solicitante: string }>(`select distinct solicitante from public.linkagens`)).rows.length
      ).then((n) => [n])
    expect(await ver(outroVendedor)).toEqual([1])
    expect((await ver(john))[0]).toBeGreaterThan(1)
  })

  it('ponte só com service_role', async () => {
    await expect(
      como(db, { uid: john }, (tx) => tx.query(`select * from public.ponte_pegar('consultando', 1)`))
    ).rejects.toThrow(/permission denied/)
  })
})
