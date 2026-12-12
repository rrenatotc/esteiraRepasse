// O servidor do WhatsApp (n8n + Evolution, via PM2) roda num PC da loja. Quando
// o PC hiberna, a conexão do Evolution com o WhatsApp "congela": continua
// dizendo conectado, mas nada sai. Reiniciar o Evolution resolve, e a sessão
// do chip volta sozinha (sem QR Code).
import { app, powerMonitor } from 'electron'
import log from 'electron-log/main'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** Pasta do servidor neste PC, ou null se ele não roda aqui. */
export function pastaServidor(): string | null {
  const candidatas = [
    process.env.ESTEIRA_WHATSAPP_SERVIDOR,
    join(app.getPath('home'), 'Desktop', 'repositorioR', 'esteira-repasse', 'whatsapp-servidor')
  ].filter((p): p is string => !!p)
  return candidatas.find((p) => existsSync(join(p, 'node_modules', '.bin', 'pm2.cmd'))) ?? null
}

export function statusServidor(): { instalado: boolean } {
  return { instalado: pastaServidor() !== null }
}

/** Reinicia o Evolution. Resolve quando o PM2 terminar. */
export function reconectar(): Promise<void> {
  const pasta = pastaServidor()
  if (!pasta)
    return Promise.reject(new Error('O servidor do WhatsApp não está instalado neste computador.'))
  return new Promise((resolve, reject) => {
    execFile(
      'cmd.exe',
      ['/d', '/c', join(pasta, 'node_modules', '.bin', 'pm2.cmd'), 'restart', 'evolution'],
      { cwd: pasta, windowsHide: true, timeout: 60_000 },
      (erro) => {
        if (erro) {
          log.warn('Falha ao reiniciar o Evolution', erro)
          reject(
            new Error(
              'Não foi possível reiniciar o servidor do WhatsApp. Veja se o PC do servidor está ligado.'
            )
          )
        } else {
          log.info('Evolution reiniciado para reconectar o WhatsApp')
          resolve()
        }
      }
    )
  })
}

/** Ao acordar o PC, reinicia o Evolution (só onde o servidor está instalado). */
export function reconectarAoAcordar(): void {
  powerMonitor.on('resume', () => {
    if (!pastaServidor()) return
    log.info('PC acordou: reiniciando o Evolution em 30 s')
    setTimeout(() => void reconectar().catch(() => undefined), 30_000)
  })
}
