// Pasta do carro na rede: observa a _Entrada, lê os PDFs do Bravos, move para
// a pasta certa e gera os documentos em Word. O banco fica com o renderer:
// aqui só se mexe em arquivo.
//
// Regra: tudo que o renderer pede vem como caminho relativo a uma das pastas
// configuradas, e é conferido antes de tocar no disco.
import { dialog, powerMonitor, shell } from 'electron'
import log from 'electron-log/main'
import { existsSync } from 'node:fs'
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  unlink,
  writeFile
} from 'node:fs/promises'
import { basename, extname, join, resolve, sep } from 'node:path'
import { watch, type FSWatcher } from 'chokidar'
import { CANAIS } from '../../shared/canais'
import {
  caminhoRelativoValido,
  ehAutorizacao,
  ehProcuracao,
  juntarDocumentosCliente,
  lerDocumentoCliente,
  nomeCitaChassi,
  preencherRtf,
  type DadosCliente,
  lerPdf,
  mimeParaEnvio,
  nomeArquivoPadrao,
  nomeCitaPlaca,
  sugerirPastasLojista,
  type ArquivoDaPasta,
  type ArquivoLido,
  type ArquivoParaEnvio,
  type BasePasta,
  type LeituraPdf,
  type PastaLojista,
  type StatusDocumentos,
  type TipoDocumento
} from '../../shared/documentos'
import { montarDocx } from '../../shared/docx'
import modeloRequerimento from './requerimento-atpv.rtf?raw'
import { janelaPrincipal } from '../janela'
import { notificar } from '../notificacoes'
import { store } from '../store'

const ENTRADA = '_Entrada'
const REVISAR = '_Revisar'
const SUFIXO_MOTIVO = '.motivo.txt'

const CHAVE: Record<BasePasta, 'pastaRepasse' | 'pastaLojistas' | 'pastaProcuracoes'> = {
  repasse: 'pastaRepasse',
  lojistas: 'pastaLojistas',
  procuracoes: 'pastaProcuracoes'
}

function raiz(base: BasePasta = 'repasse'): string {
  return store.get(CHAVE[base])
}

/** Caminho absoluto dentro de uma pasta configurada; recusa qualquer fuga. */
function dentro(base: BasePasta, relativo: string): string {
  if (relativo !== '' && !caminhoRelativoValido(relativo))
    throw new Error('Caminho de arquivo inválido.')
  const pasta = resolve(raiz(base))
  const alvo = resolve(pasta, relativo)
  if (alvo !== pasta && !alvo.startsWith(pasta + sep))
    throw new Error('Caminho de arquivo inválido.')
  return alvo
}

function exigirRaiz(): void {
  if (!existsSync(raiz())) {
    throw new Error(
      `A pasta do Repasse (${raiz()}) não está acessível neste computador. Confira a rede ou escolha a pasta em Ajustes.`
    )
  }
}

const ehPdf = (nome: string): boolean =>
  extname(nome).toLowerCase() === '.pdf' && !nome.startsWith('~$')

// Leitura de PDF -----------------------------------------------------------

async function textoDoPdf(caminho: string): Promise<string> {
  // unpdf só existe como módulo ES; entra no bundle do main (electron.vite.config).
  const { extractText, getDocumentProxy } = await import('unpdf')
  const pdf = await getDocumentProxy(new Uint8Array(await readFile(caminho)))
  try {
    // Só as duas primeiras páginas: proposta e DANFE trazem tudo na primeira.
    const { text } = await extractText(pdf, { mergePages: false })
    return text.slice(0, 2).join('\n')
  } finally {
    await (pdf as { destroy?: () => Promise<void> }).destroy?.()
  }
}

async function lerArquivo(caminho: string): Promise<LeituraPdf> {
  try {
    return lerPdf(await textoDoPdf(caminho))
  } catch (erro) {
    log.warn(`Não foi possível ler o PDF ${caminho}`, erro)
    return lerPdf('')
  }
}

// Entrada e revisão --------------------------------------------------------

async function pdfsDe(pasta: string): Promise<string[]> {
  if (!existsSync(pasta)) return []
  const itens = await readdir(pasta, { withFileTypes: true })
  return itens
    .filter((i) => i.isFile() && ehPdf(i.name))
    .map((i) => i.name)
    .sort()
}

/** PDFs esperando na _Entrada, já lidos. */
export async function entrada(): Promise<ArquivoLido[]> {
  const pasta = join(raiz(), ENTRADA)
  const lidos: ArquivoLido[] = []
  for (const arquivo of await pdfsDe(pasta)) {
    lidos.push({
      arquivo,
      origem: 'entrada',
      leitura: await lerArquivo(join(pasta, arquivo)),
      motivo: null
    })
  }
  return lidos
}

/** PDFs que o sistema não arquivou sozinho, com o motivo. */
export async function revisar(): Promise<ArquivoLido[]> {
  const pasta = join(raiz(), REVISAR)
  const lidos: ArquivoLido[] = []
  for (const arquivo of await pdfsDe(pasta)) {
    const motivo = await readFile(join(pasta, arquivo + SUFIXO_MOTIVO), 'utf8').catch(() => null)
    lidos.push({
      arquivo,
      origem: 'revisar',
      leitura: await lerArquivo(join(pasta, arquivo)),
      motivo: motivo?.trim() || null
    })
  }
  return lidos
}

function nomeSimples(nome: string): string {
  if (
    nome !== basename(nome) ||
    !nome.trim() ||
    nome === '.' ||
    nome === '..' ||
    /[\\/:*?"<>|]/.test(nome)
  ) {
    throw new Error('Nome de arquivo inválido.')
  }
  return nome
}

async function moverUmaVez(de: string, para: string): Promise<void> {
  try {
    await rename(de, para)
  } catch {
    // Outra unidade, ou destino já existe e está em uso: copia e apaga a origem.
    await copyFile(de, para)
    await unlink(de)
  }
}

/** Na rede o arquivo fica preso por alguns segundos (antivírus, WhatsApp): tenta de novo. */
async function mover(de: string, para: string): Promise<void> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await moverUmaVez(de, para)
    } catch (erro) {
      const codigo = (erro as NodeJS.ErrnoException).code
      if (tentativa >= 6 || (codigo !== 'EBUSY' && codigo !== 'EPERM')) throw erro
      await new Promise((ok) => setTimeout(ok, 2000))
    }
  }
}

/** Primeiro nome livre na pasta: "Comprovante.pdf", "Comprovante 2.pdf"... */
async function nomeLivre(pasta: string, nome: string): Promise<string> {
  const ext = extname(nome)
  const semExt = nome.slice(0, nome.length - ext.length)
  for (let n = 1; n < 200; n++) {
    const candidato = n === 1 ? nome : `${semExt} ${n}${ext}`
    if (!existsSync(join(pasta, candidato))) return candidato
  }
  throw new Error(`Já existem arquivos demais com o nome ${nome}.`)
}

/** Move um PDF da _Entrada (ou do _Revisar) para a pasta do carro. Devolve o caminho relativo. */
export async function arquivar(pedido: {
  origem: 'entrada' | 'revisar'
  arquivo: string
  pasta: string
  nome: string
}): Promise<string> {
  exigirRaiz()
  const origem = join(
    raiz(),
    pedido.origem === 'entrada' ? ENTRADA : REVISAR,
    nomeSimples(pedido.arquivo)
  )
  const destino = dentro('repasse', pedido.pasta)
  const nome = nomeSimples(pedido.nome)
  if (!existsSync(origem)) throw new Error(`O arquivo ${pedido.arquivo} não está mais na pasta.`)
  await mkdir(destino, { recursive: true })
  // O mesmo documento salvo de novo substitui o anterior.
  await rm(join(destino, nome), { force: true })
  await mover(origem, join(destino, nome))
  if (pedido.origem === 'revisar') await rm(origem + SUFIXO_MOTIVO, { force: true })
  log.info(`Documento arquivado: ${pedido.pasta}/${nome}`)
  return `${pedido.pasta}/${nome}`
}

/**
 * Tira o PDF da _Entrada e deixa no _Revisar com o motivo ao lado. Se ele já
 * está no _Revisar (nova tentativa que falhou), só atualiza o motivo: o antigo
 * pode não valer mais.
 */
export async function rejeitar(pedido: {
  arquivo: string
  motivo: string
  origem?: 'entrada' | 'revisar'
}): Promise<void> {
  exigirRaiz()
  if (pedido.origem === 'revisar') {
    const pdf = join(raiz(), REVISAR, nomeSimples(pedido.arquivo))
    if (!existsSync(pdf)) return
    const motivo = pedido.motivo.trim()
    const antigo = await readFile(pdf + SUFIXO_MOTIVO, 'utf8').catch(() => null)
    if (antigo?.trim() !== motivo) await writeFile(pdf + SUFIXO_MOTIVO, motivo + '\n', 'utf8')
    return
  }
  const origem = join(raiz(), ENTRADA, nomeSimples(pedido.arquivo))
  if (!existsSync(origem)) return
  const pasta = join(raiz(), REVISAR)
  await mkdir(pasta, { recursive: true })
  const nome = await nomeLivre(pasta, pedido.arquivo)
  await mover(origem, join(pasta, nome))
  await writeFile(join(pasta, nome + SUFIXO_MOTIVO), pedido.motivo.trim() + '\n', 'utf8')
  log.info(`Documento para revisar: ${nome} (${pedido.motivo})`)
  notificar({
    titulo: 'Documento para revisar',
    corpo: `${nome}: ${pedido.motivo}`.slice(0, 380),
    rota: '/documentos'
  })
}

/** Grava um PDF na _Entrada (sem sobrescrever) e devolve o nome usado. */
export async function salvarNaEntrada(pedido: { nome: string; base64: string }): Promise<string> {
  exigirRaiz()
  const pasta = join(raiz(), ENTRADA)
  await mkdir(pasta, { recursive: true })
  const nome = await nomeLivre(pasta, nomeSimples(pedido.nome))
  await writeFile(join(pasta, nome), Buffer.from(pedido.base64, 'base64'))
  log.info(`PDF do grupo do WhatsApp gravado na _Entrada: ${nome}`)
  return nome
}

// Observação ---------------------------------------------------------------

let observador: FSWatcher | null = null

export function status(): StatusDocumentos {
  return {
    repasse: raiz('repasse'),
    lojistas: raiz('lojistas'),
    procuracoes: raiz('procuracoes'),
    acessivel: existsSync(raiz()),
    observando: observador !== null
  }
}

async function aoDetectar(caminho: string): Promise<void> {
  if (!ehPdf(basename(caminho))) return
  const lido: ArquivoLido = {
    arquivo: basename(caminho),
    origem: 'entrada',
    leitura: await lerArquivo(caminho),
    motivo: null
  }
  janelaPrincipal()?.webContents.send(CANAIS.eventoDocumentoLido, lido)
}

/** Liga ou desliga a observação da _Entrada (só o PC do repasse liga). */
let observando = false
let religar: NodeJS.Timeout | null = null

/** A pasta de rede cai quando o PC dorme: tenta religar a cada 30 s. */
function agendarReligar(): void {
  if (religar || !observando) return
  religar = setTimeout(() => {
    religar = null
    if (!observando) return
    void observar(true).then(() => {
      if (!observador) agendarReligar()
    })
  }, 30_000)
}

let ouvindoResume = false

export async function observar(ativo: boolean): Promise<StatusDocumentos> {
  observando = ativo
  if (!ouvindoResume) {
    ouvindoResume = true
    // Depois de dormir, a unidade G: volta sozinha mas o observador não.
    powerMonitor.on('resume', () => {
      if (observando) setTimeout(() => void observar(true), 20_000)
    })
  }
  await observador?.close()
  observador = null
  if (ativo && !existsSync(raiz())) {
    log.warn('Pasta do repasse indisponível; tentando de novo em 30 s')
    agendarReligar()
  }
  if (ativo && existsSync(raiz())) {
    const pasta = join(raiz(), ENTRADA)
    try {
      await mkdir(pasta, { recursive: true })
      const novo = watch(pasta, {
        depth: 0,
        // Lê também o que já estava lá (caiu a rede, Esteira fechada...).
        ignoreInitial: false,
        awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 200 },
        // Pasta de rede: eventos nativos falham em compartilhamentos SMB.
        usePolling: /^(\\\\|[^cC]:)/.test(pasta),
        interval: 3000
      })
      novo
        .on('add', (c) => void aoDetectar(c))
        .on('error', (erro) => {
          log.warn('Observação da _Entrada falhou; religando em 30 s', erro)
          agendarReligar()
        })
      await new Promise<void>((ok) => novo.once('ready', () => ok()))
      observador = novo
      log.info(`Observando documentos em ${pasta}`)
    } catch (erro) {
      log.error(`Não foi possível observar ${pasta}`, erro)
      agendarReligar()
    }
  }
  return status()
}

export async function encerrar(): Promise<void> {
  observando = false
  if (religar) clearTimeout(religar)
  await observador?.close()
  observador = null
}

export async function escolherPasta(base: BasePasta): Promise<StatusDocumentos | null> {
  const titulos: Record<BasePasta, string> = {
    repasse: 'Pasta do Repasse (onde ficam as pastas dos carros)',
    lojistas: 'Pasta com os documentos dos lojistas',
    procuracoes: 'Pasta com as procurações dos clientes'
  }
  const janela = janelaPrincipal()
  const opcoes: Electron.OpenDialogOptions = {
    title: titulos[base],
    defaultPath: existsSync(raiz(base)) ? raiz(base) : undefined,
    properties: ['openDirectory']
  }
  const { canceled, filePaths } = janela
    ? await dialog.showOpenDialog(janela, opcoes)
    : await dialog.showOpenDialog(opcoes)
  if (canceled || !filePaths[0]) return null
  store.set(CHAVE[base], filePaths[0])
  indice.delete(base)
  if (base === 'repasse' && observador) await observar(true)
  return status()
}

// Pasta do carro -----------------------------------------------------------

export async function listar(pasta: string): Promise<ArquivoDaPasta[]> {
  const alvo = dentro('repasse', pasta)
  if (!existsSync(alvo)) return []
  const arquivos: ArquivoDaPasta[] = []
  for (const item of await readdir(alvo, { withFileTypes: true })) {
    if (!item.isFile() || item.name.startsWith('~$')) continue
    const info = await stat(join(alvo, item.name))
    arquivos.push({ nome: item.name, modificadoEm: info.mtime.toISOString() })
  }
  return arquivos.sort((a, b) => a.nome.localeCompare(b.nome))
}

/** Abre uma pasta ou arquivo no Windows. Cria a pasta do carro se ainda não existir. */
export async function abrir(pedido: {
  base: BasePasta
  caminho: string
  criar?: boolean
}): Promise<void> {
  const alvo = dentro(pedido.base, pedido.caminho)
  if (pedido.criar && pedido.base === 'repasse') {
    exigirRaiz()
    await mkdir(alvo, { recursive: true })
  }
  if (!existsSync(alvo)) throw new Error('Esse arquivo ou pasta não existe mais.')
  const erro = await shell.openPath(alvo)
  if (erro) throw new Error(`Não foi possível abrir: ${erro}`)
}

/** Escolhe um arquivo e copia para a pasta do carro com o nome padrão. Null se cancelado. */
export async function anexar(pedido: {
  pasta: string
  tipo: TipoDocumento
  numero: string | null
}): Promise<string | null> {
  exigirRaiz()
  const destino = dentro('repasse', pedido.pasta)
  const janela = janelaPrincipal()
  const opcoes: Electron.OpenDialogOptions = {
    title: 'Escolha o arquivo',
    properties: ['openFile'],
    filters: [
      { name: 'Documentos', extensions: ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'odt'] },
      { name: 'Todos os arquivos', extensions: ['*'] }
    ]
  }
  const { canceled, filePaths } = janela
    ? await dialog.showOpenDialog(janela, opcoes)
    : await dialog.showOpenDialog(opcoes)
  if (canceled || !filePaths[0]) return null
  await mkdir(destino, { recursive: true })
  const nome = await nomeLivre(
    destino,
    nomeArquivoPadrao(pedido.tipo, pedido.numero, extname(filePaths[0]) || '.pdf')
  )
  await copyFile(filePaths[0], join(destino, nome))
  log.info(`Documento anexado: ${pedido.pasta}/${nome}`)
  return `${pedido.pasta}/${nome}`
}

/** Gera o Word (acordo ou requerimento) na pasta do carro e abre. Devolve o caminho relativo. */
export async function gerar(pedido: {
  pasta: string
  nome: string
  titulo: string
  texto: string
}): Promise<string> {
  exigirRaiz()
  const destino = dentro('repasse', pedido.pasta)
  const nome = nomeSimples(pedido.nome)
  if (extname(nome).toLowerCase() !== '.docx')
    throw new Error('O documento gerado precisa ser .docx.')
  await mkdir(destino, { recursive: true })
  try {
    await writeFile(join(destino, nome), montarDocx(pedido.titulo, pedido.texto))
  } catch (erro) {
    if (
      (erro as NodeJS.ErrnoException).code === 'EBUSY' ||
      (erro as NodeJS.ErrnoException).code === 'EPERM'
    ) {
      throw new Error(`Feche o arquivo "${nome}" no Word e gere de novo.`, { cause: erro })
    }
    throw erro
  }
  log.info(`Documento gerado: ${pedido.pasta}/${nome}`)
  void shell.openPath(join(destino, nome))
  return `${pedido.pasta}/${nome}`
}

/**
 * Requerimento da ATPV-e: o arquivo original do repasse (RTF, abre no Word)
 * com os dados trocados. Formatação idêntica ao modelo.
 */
export async function gerarRequerimento(pedido: {
  pasta: string
  nome: string
  valores: Record<string, string>
}): Promise<string> {
  exigirRaiz()
  const destino = dentro('repasse', pedido.pasta)
  const nome = nomeSimples(pedido.nome)
  await mkdir(destino, { recursive: true })
  try {
    await writeFile(join(destino, nome), preencherRtf(modeloRequerimento, pedido.valores), 'latin1')
  } catch (erro) {
    const codigo = (erro as NodeJS.ErrnoException).code
    if (codigo === 'EBUSY' || codigo === 'EPERM') {
      throw new Error(`Feche o arquivo "${nome}" no Word e gere de novo.`, { cause: erro })
    }
    throw erro
  }
  log.info(`Requerimento gerado: ${pedido.pasta}/${nome}`)
  void shell.openPath(join(destino, nome))
  return `${pedido.pasta}/${nome}`
}

// Pastas que já existem na rede (só leitura) ----------------------------------

interface Indice {
  em: number
  /** Caminhos relativos de arquivos e pastas. */
  nomes: string[]
}
const indice = new Map<BasePasta, Indice>()
const VALIDADE_INDICE_MS = 5 * 60_000

async function percorrer(
  pasta: string,
  relativo: string,
  nivel: number,
  nomes: string[]
): Promise<void> {
  let itens
  try {
    itens = await readdir(pasta, { withFileTypes: true })
  } catch {
    return // sem permissão ou pasta removida: segue
  }
  for (const item of itens) {
    const rel = relativo ? `${relativo}/${item.name}` : item.name
    nomes.push(rel)
    if (item.isDirectory() && nivel > 1 && nomes.length < 60_000) {
      await percorrer(join(pasta, item.name), rel, nivel - 1, nomes)
    }
  }
}

async function nomesDe(base: BasePasta, niveis: number): Promise<string[]> {
  const guardado = indice.get(base)
  if (guardado && Date.now() - guardado.em < VALIDADE_INDICE_MS) return guardado.nomes
  const nomes: string[] = []
  if (existsSync(raiz(base))) await percorrer(raiz(base), '', niveis, nomes)
  indice.set(base, { em: Date.now(), nomes })
  return nomes
}

/**
 * Arquivos do cliente em "procuraçoes": os da pasta cujo nome cita a placa
 * (nos dois formatos) ou o chassi, e os arquivos soltos que citam. Devolve só
 * arquivos.
 */
async function arquivosDaPlaca(placa: string, chassi?: string | null): Promise<string[]> {
  const nomes = await nomesDe('procuracoes', 4)
  const cita = (rel: string): boolean => {
    const nome = rel.slice(rel.lastIndexOf('/') + 1)
    return nomeCitaPlaca(nome, placa) || nomeCitaChassi(nome, chassi)
  }
  const citam = nomes.filter(cita)
  const arquivos = new Set<string>()
  for (const rel of citam) {
    // Uma pasta com a placa no nome: valem os arquivos de dentro dela.
    const dentroDela = nomes.filter(
      (n) => n.startsWith(rel + '/') && !n.slice(rel.length + 1).includes('/')
    )
    if (dentroDela.length > 0) dentroDela.forEach((n) => arquivos.add(n))
    else if (/\.[A-Za-z0-9]{2,5}$/.test(rel)) arquivos.add(rel)
  }
  return [...arquivos]
}

export async function procuracoesDaPlaca(placa: string): Promise<string[]> {
  // Só é procuração o que diz que é: autorização, ATPV, requerimento, CRLV
  // etc. guardados na mesma pasta ficam de fora.
  return (await arquivosDaPlaca(placa))
    .filter((rel) => ehProcuracao(rel.slice(rel.lastIndexOf('/') + 1)))
    .sort((a, b) => Number(!!mimeParaEnvio(b)) - Number(!!mimeParaEnvio(a)) || a.localeCompare(b))
    .slice(0, 10)
}

const ehCrlv = (nome: string): boolean => /CRLV|\bCRV\b|LICENCIAMENTO/i.test(nome)

/** Procuração primeiro, depois AFU, CRLV e o resto (há procurações com nome de código). */
function prioridade(rel: string): number {
  const nome = rel.slice(rel.lastIndexOf('/') + 1)
  if (ehProcuracao(nome)) return 0
  if (ehAutorizacao(nome)) return 1
  if (ehCrlv(nome)) return 2
  if (/RELATORIO|VALIDAR|CNH|NOTA|PROPOSTA|REQUERIMENTO|ACORDO|ATPV/i.test(nome)) return 9
  return 3
}

/**
 * Quem vende o carro (nome e CPF/CNPJ), chassi, renavam e a empresa que
 * recebe a procuração: lidos da procuração, da AFU e do CRLV do cliente, na
 * pasta de procurações e na pasta do carro. Null se nada deu para ler.
 */
export async function dadosDaProcuracao(pedido: {
  placa: string
  chassi?: string | null
  pasta?: string | null
}): Promise<DadosCliente | null> {
  const candidatos: { base: BasePasta; rel: string }[] = (
    await arquivosDaPlaca(pedido.placa, pedido.chassi)
  ).map((rel) => ({ base: 'procuracoes' as const, rel }))
  // Procuração ou AFU anexadas na pasta do carro também valem.
  if (pedido.pasta) {
    const daPasta = await listar(pedido.pasta).catch(() => [])
    for (const a of daPasta) {
      // Na pasta do carro, a nota fiscal também serve: traz chassi e renavam.
      if (prioridade(a.nome) < 3 || /^Nota fiscal/i.test(a.nome))
        candidatos.push({ base: 'repasse', rel: `${pedido.pasta}/${a.nome}` })
    }
  }
  const ordem = (c: { base: BasePasta; rel: string }): number =>
    c.base === 'repasse' && /\/Nota fiscal[^/]*$/i.test(c.rel) ? 4 : prioridade(c.rel)
  const pdfs = candidatos
    .filter((c) => ehPdf(c.rel.slice(c.rel.lastIndexOf('/') + 1)) && ordem(c) < 9)
    .sort((a, b) => ordem(a) - ordem(b))
    .slice(0, 16)
  const lidos: { arquivo: string; doc: NonNullable<ReturnType<typeof lerDocumentoCliente>> }[] = []
  for (const c of pdfs) {
    try {
      const doc = lerDocumentoCliente(await textoDoPdf(dentro(c.base, c.rel)))
      if (doc) lidos.push({ arquivo: c.rel, doc })
    } catch (erro) {
      log.warn(`Não foi possível ler ${c.rel}`, erro)
    }
    // Já tem tudo de uma procuração e um CRLV: não precisa ler o resto.
    const junto = juntarDocumentosCliente(lidos, pedido)
    if (junto?.nome && junto.documento && junto.chassi && junto.renavam && junto.procuradora?.cnpj)
      break
  }
  return juntarDocumentosCliente(lidos, pedido)
}

const LIMITE_ENVIO = 15 * 1024 * 1024

/** Lê um PDF ou imagem de uma das pastas configuradas, para enviar pelo WhatsApp. */
export async function lerParaEnvio(pedido: {
  base: BasePasta
  caminho: string
}): Promise<ArquivoParaEnvio> {
  const alvo = dentro(pedido.base, pedido.caminho)
  const nome = basename(alvo)
  const mime = mimeParaEnvio(nome)
  if (!mime) throw new Error(`"${nome}" não é PDF nem imagem: não dá para enviar pelo WhatsApp.`)
  const info = await stat(alvo).catch(() => null)
  if (!info?.isFile()) throw new Error(`O arquivo "${nome}" não existe mais.`)
  if (info.size > LIMITE_ENVIO)
    throw new Error(`"${nome}" tem mais de 15 MB: grande demais para o WhatsApp.`)
  return { nome, mime, base64: (await readFile(alvo)).toString('base64') }
}

let pastasLojistas: { em: number; base: string; nomes: string[] } | null = null

async function pastasDeLojistas(): Promise<string[]> {
  const base = raiz('lojistas')
  if (
    pastasLojistas &&
    pastasLojistas.base === base &&
    Date.now() - pastasLojistas.em < VALIDADE_INDICE_MS
  ) {
    return pastasLojistas.nomes
  }
  const itens = existsSync(base) ? await readdir(base, { withFileTypes: true }).catch(() => []) : []
  const nomes = itens.filter((i) => i.isDirectory()).map((i) => i.name)
  pastasLojistas = { em: Date.now(), base, nomes }
  return nomes
}

/** Pasta do lojista em "documentos lojistas": sugestões pelo nome e arquivos da escolhida. */
export async function pastaDoLojista(pedido: {
  nomes: string[]
  pasta: string | null
}): Promise<PastaLojista> {
  const pastas = await pastasDeLojistas()
  const sugestoes = sugerirPastasLojista(pedido.nomes, pastas)
  let arquivos: ArquivoDaPasta[] = []
  if (pedido.pasta) {
    const alvo = dentro('lojistas', pedido.pasta)
    if (existsSync(alvo)) {
      for (const item of await readdir(alvo, { withFileTypes: true })) {
        if (!item.isFile()) continue
        const info = await stat(join(alvo, item.name))
        arquivos.push({ nome: item.name, modificadoEm: info.mtime.toISOString() })
      }
      arquivos = arquivos.sort((a, b) => a.nome.localeCompare(b.nome))
    }
  }
  const contrato = arquivos.find((a) => /contrato/i.test(a.nome))?.nome ?? null
  return { sugestoes, arquivos, contratoSocial: contrato }
}
