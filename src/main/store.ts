import { randomUUID } from 'node:crypto'
import Store from 'electron-store'
import type { Config } from '../shared/ipc'

interface Esquema extends Config {
  /** Raiz das pastas dos carros, na rede. */
  pastaRepasse: string
  /** "documentos lojistas": contrato social, CNH... (só leitura). */
  pastaLojistas: string
  /** Procurações dos clientes, por filial (só leitura). */
  pastaProcuracoes: string
  installId: string
  /** Sessão do Supabase por chave, cifrada com safeStorage (base64). */
  sessao: Record<string, string>
  /** Última versão cujas novidades o usuário já viu. */
  ultimaVersaoVista: string | null
}

export const store = new Store<Esquema>({
  name: 'esteira',
  defaults: {
    installId: randomUUID(),
    sessao: {},
    ultimaVersaoVista: null,
    pastaRepasse: 'G:\\repasse\\ESTEIRA DO REPASSE',
    pastaLojistas: 'G:\\repasse\\documentos lojistas',
    pastaProcuracoes: 'G:\\procuraçoes',
    iniciarComWindows: false,
    notificacoes: true,
    pastaBravos: null,
    aplicarEstoqueAutomatico: false
  }
})

export function lerConfig(): Config {
  return {
    iniciarComWindows: store.get('iniciarComWindows'),
    notificacoes: store.get('notificacoes'),
    pastaBravos: store.get('pastaBravos'),
    aplicarEstoqueAutomatico: store.get('aplicarEstoqueAutomatico')
  }
}
