// Observa a pasta rel do Bravos. awaitWriteFinish evita ler o arquivo
// enquanto o Bravos ainda está escrevendo.
import { watch, type FSWatcher } from 'chokidar'
import { readdirSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { ehPlanilha } from './leitor'

export interface Observador {
  parar: () => Promise<void>
}

export function observarPasta(
  pasta: string,
  aoDetectar: (caminho: string) => void,
  estabilidadeMs = 2000
): Promise<Observador> {
  // O Bravos as vezes salva a exportacao fora da pasta rel: observa a pasta de cima tambem.
  const pastas = basename(pasta).toLowerCase() === 'rel' ? [pasta, dirname(pasta)] : [pasta]
  const observador: FSWatcher = watch(pastas, {
    depth: 0,
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: estabilidadeMs, pollInterval: 100 }
  })
  // Só vale a exportação mais nova: o Windows às vezes "toca" todos os
  // arquivos antigos da pasta e eles não podem sobrescrever o estoque atual.
  let maisNovo = 0
  try {
    for (const p of pastas) {
      for (const nome of readdirSync(p)) {
        if (ehPlanilha(nome)) maisNovo = Math.max(maisNovo, statSync(join(p, nome)).mtimeMs)
      }
    }
  } catch {
    // pasta inacessível: o chokidar avisa
  }
  const tratar = (caminho: string, st?: { mtimeMs: number }): void => {
    if (!ehPlanilha(caminho)) return
    let mtime = st?.mtimeMs
    if (mtime === undefined) {
      try {
        mtime = statSync(caminho).mtimeMs
      } catch {
        return
      }
    }
    if (mtime < maisNovo) return
    maisNovo = mtime
    aoDetectar(caminho)
  }
  observador.on('add', tratar).on('change', tratar)
  return new Promise((resolve, reject) => {
    observador.once('ready', () => resolve({ parar: () => observador.close() }))
    observador.once('error', reject)
  })
}
