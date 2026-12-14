// Cadastro próprio: conta nasce inativa, com nome e loja escolhidos.
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { como, criarBanco } from './banco'

let db: PGlite

beforeAll(async () => {
  db = await criarBanco()
})

async function cadastrar(email: string, meta: Record<string, string>): Promise<{ nome: string; ativo: boolean; papel: string; loja: string | null }> {
  const {
    rows: [{ id }]
  } = await db.query<{ id: string }>(
    `insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), $1, $2::jsonb) returning id`,
    [email, JSON.stringify(meta)]
  )
  const { rows } = await db.query<{ nome: string; ativo: boolean; papel: string; loja: string | null }>(
    `select p.nome, p.ativo, p.papel, l.codigo loja from public.perfis p left join public.lojas l on l.id = p.loja_id where p.id = $1`,
    [id]
  )
  return rows[0]
}

describe('cadastro próprio', () => {
  it('nasce vendedor inativo, com nome e loja do formulário', async () => {
    expect(await cadastrar('carla@carburgo.com.br', { nome: ' Carla Souza ', loja: '4.2' })).toEqual({
      nome: 'Carla Souza',
      ativo: false,
      papel: 'vendedor',
      loja: '4.2'
    })
  })

  it('loja inválida fica sem loja; sem nome usa o começo do e-mail', async () => {
    expect(await cadastrar('dudu@carburgo.com.br', { loja: '9.9' })).toMatchObject({ nome: 'dudu', loja: null })
  })

  it('lojas_para_cadastro funciona sem login e traz só código e nome', async () => {
    const lojas = await como(db, 'anon', async (tx) => (await tx.query<{ codigo: string; nome: string }>(`select * from public.lojas_para_cadastro()`)).rows)
    expect(lojas).toHaveLength(12)
    expect(lojas[0]).toEqual({ codigo: '2.1', nome: 'Novo Hamburgo' })
  })

  it('sem login a tabela de lojas continua fechada', async () => {
    await expect(como(db, 'anon', (tx) => tx.query(`select * from public.lojas`))).rejects.toThrow(/permission denied/)
  })
})
