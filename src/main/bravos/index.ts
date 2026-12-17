// Leitura direta do Bravos (Oracle ORACAR) pelo app. Só SELECT: a trava
// abaixo recusa qualquer outro comando antes de chegar ao banco. A gravação
// das linkagens aprovadas continua na ponte.
//
// Host, serviço e usuário são fixos; a senha é digitada uma vez por PC em
// Ajustes e fica cifrada (safeStorage/DPAPI). Nunca vai no executável.
import oracledb from 'oracledb'
import log from 'electron-log/main'
import type {
  PedidoConsultaBravos,
  ResultadoConsultaBravos,
  StatusBravos
} from '../../shared/linkagem'
import { safeStorage } from 'electron'
import { store } from '../store'
import {
  consultar as consultarPlaca,
  mensagemErro,
  sqlSomenteLeitura,
  type Binds,
  type Leitor
} from './consulta'

const ORACLE = {
  user: 'REPASSE',
  connectString: '10.40.100.254:1521/ORACAR'
}

let pool: oracledb.Pool | null = null
let ultimoErro: string | null = null

// Fora de store.sessao de propósito: o renderer lê a sessão por IPC, e a
// senha do Oracle nunca deve chegar ao renderer.
function senha(): string | null {
  const cifrada = store.get('bravosSenha')
  if (!cifrada || !safeStorage.isEncryptionAvailable()) return null
  try {
    return safeStorage.decryptString(Buffer.from(cifrada, 'base64'))
  } catch {
    store.set('bravosSenha', null)
    return null
  }
}

function guardarSenha(valor: string | null): void {
  if (valor === null || !safeStorage.isEncryptionAvailable()) {
    store.set('bravosSenha', null)
    return
  }
  store.set('bravosSenha', safeStorage.encryptString(valor).toString('base64'))
}

async function fecharPool(): Promise<void> {
  const p = pool
  pool = null
  await p?.close(5).catch(() => undefined)
}

async function obterPool(): Promise<oracledb.Pool> {
  if (pool) return pool
  const s = senha()
  if (!s) throw new Error('SEM_SENHA')
  pool = await oracledb.createPool({
    user: ORACLE.user,
    password: s,
    connectString: ORACLE.connectString,
    poolMin: 0,
    poolMax: 2,
    poolIncrement: 1,
    poolTimeout: 120,
    queueTimeout: 20_000
  })
  return pool
}

async function comLeitor<T>(fn: (db: Leitor) => Promise<T>): Promise<T> {
  const con = await (await obterPool()).getConnection()
  con.callTimeout = 30_000
  const db: Leitor = {
    async executar<R>(sql: string, binds: Binds): Promise<R[]> {
      if (!sqlSomenteLeitura(sql)) throw new Error('Bloqueado: o app só lê do Bravos.')
      const r = await con.execute<R>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT })
      return (r.rows ?? []) as R[]
    }
  }
  try {
    return await fn(db)
  } finally {
    await con.rollback().catch(() => undefined)
    await con.close().catch(() => undefined)
  }
}

async function tratarFalha(erro: unknown): Promise<string> {
  const msg = mensagemErro(erro)
  ultimoErro = msg
  log.warn('Bravos: consulta falhou', (erro as Error)?.message ?? erro)
  // Senha errada não pode ficar tentando: bloquearia o usuário REPASSE.
  if (/ORA-(01017|28000)/.test((erro as Error)?.message ?? '')) guardarSenha(null)
  await fecharPool()
  return msg
}

export async function status(): Promise<StatusBravos> {
  return { configurado: !!senha(), erro: ultimoErro }
}

export async function salvarSenha(nova: string): Promise<StatusBravos> {
  await fecharPool()
  guardarSenha(nova)
  if (!senha())
    return { configurado: false, erro: 'Este PC não conseguiu guardar a senha cifrada.' }
  return testar()
}

export async function testar(): Promise<StatusBravos> {
  if (!senha()) return { configurado: false, erro: null }
  try {
    await comLeitor((db) => db.executar('select 1 ok from dual', {}))
    ultimoErro = null
    return { configurado: true, erro: null }
  } catch (erro) {
    return { configurado: !!senha(), erro: await tratarFalha(erro) }
  }
}

/** Erro de conexão ou senha vira `{ ok: false, falhaConexao: true }`: o pedido fica na fila. */
export async function consultar(p: PedidoConsultaBravos): Promise<ResultadoConsultaBravos> {
  if (!senha()) {
    return { ok: false, falhaConexao: true, motivo: 'Senha do Bravos não configurada neste PC.' }
  }
  try {
    const r = await comLeitor((db) => consultarPlaca(db, p))
    ultimoErro = null
    return r
  } catch (erro) {
    return { ok: false, falhaConexao: true, motivo: await tratarFalha(erro) }
  }
}

export async function encerrar(): Promise<void> {
  await fecharPool()
}
