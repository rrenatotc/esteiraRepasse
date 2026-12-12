// Gera os workflows do n8n em ./workflows. O código de cada nó fica aqui, como
// texto legível; rode `node gerar-workflows.mjs` depois de mudar algo e
// importe de novo no n8n.
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const destino = join(dirname(fileURLToPath(import.meta.url)), 'workflows')

const COMUM = `// Configuração vem do ecosystem.config.js (PM2), nunca escrita aqui.
const SUPA = $env.SUPABASE_URL
const CHAVE = $env.SUPABASE_SERVICE_KEY
const EVO = $env.EVOLUTION_URL
const EVO_CHAVE = $env.EVOLUTION_API_KEY
const INSTANCIA = $env.EVOLUTION_INSTANCIA
const http = this.helpers.httpRequest.bind(this.helpers)
const rpc = (fn, body) =>
  http({
    method: 'POST',
    url: SUPA + '/rest/v1/rpc/' + fn,
    headers: { apikey: CHAVE, Authorization: 'Bearer ' + CHAVE, 'Content-Type': 'application/json' },
    body,
    json: true
  })
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
`

const ENVIAR =
  COMUM +
  `
// Pega até 10 mensagens pendentes (a Esteira grava, o banco marca 'enviando')
// e envia uma por vez, com pausa de 3 a 8 s para não parecer robô.
const lote = (await rpc('whatsapp_pegar_pendentes', { p_limite: 10 })) || []
for (const m of lote) {
  try {
    let r
    if (m.midia_caminho) {
      // Arquivo no bucket privado: link temporário (10 min) só para este envio.
      const caminho = m.midia_caminho.split('/').map(encodeURIComponent).join('/')
      const assinado = await http({
        method: 'POST',
        url: SUPA + '/storage/v1/object/sign/whatsapp-midia/' + caminho,
        headers: { apikey: CHAVE, Authorization: 'Bearer ' + CHAVE, 'Content-Type': 'application/json' },
        body: { expiresIn: 600 },
        json: true
      })
      const nome = m.midia_nome || 'documento.pdf'
      const imagem = /\\.(jpe?g|png)$/i.test(nome)
      r = await http({
        method: 'POST',
        url: EVO + '/message/sendMedia/' + INSTANCIA,
        headers: { apikey: EVO_CHAVE, 'Content-Type': 'application/json' },
        body: {
          number: m.whatsapp,
          mediatype: imagem ? 'image' : 'document',
          mimetype: imagem ? (/png$/i.test(nome) ? 'image/png' : 'image/jpeg') : 'application/pdf',
          media: SUPA + '/storage/v1' + assinado.signedURL,
          fileName: nome,
          caption: m.texto
        },
        json: true,
        timeout: 60000
      })
    } else {
      r = await http({
        method: 'POST',
        url: EVO + '/message/sendText/' + INSTANCIA,
        headers: { apikey: EVO_CHAVE, 'Content-Type': 'application/json' },
        body: { number: m.whatsapp, text: m.texto },
        json: true,
        timeout: 30000
      })
    }
    await rpc('whatsapp_resultado_envio', { p_id: m.id, p_ok: true, p_wa_id: (r && r.key && r.key.id) || null })
  } catch (e) {
    const corpo = e.response && e.response.body ? JSON.stringify(e.response.body) : ''
    const semWhats = /exists"?\\s*:\\s*false/.test(corpo)
    // Erro 500 = conexão travada (PC hibernou). Reinicia a conexão no Evolution,
    // no máximo a cada 5 min; a mensagem volta para a fila e sai na próxima volta.
    const codigo = e.response && (e.response.status || e.response.statusCode)
    const memoria = $getWorkflowStaticData('global')
    if (codigo === 500 && Date.now() - (memoria.reiniciouEm || 0) > 5 * 60000) {
      memoria.reiniciouEm = Date.now()
      try {
        await http({ method: 'POST', url: EVO + '/instance/restart/' + INSTANCIA, headers: { apikey: EVO_CHAVE }, json: true, timeout: 30000 })
      } catch (_) {}
    }
    await rpc('whatsapp_resultado_envio', {
      p_id: m.id,
      p_ok: false,
      p_erro: semWhats ? 'Esse número não tem WhatsApp.' : String(e.message || e).slice(0, 300) + (corpo ? ' ' + corpo.slice(0, 200) : '')
    })
  }
  await esperar(3000 + Math.random() * 5000)
}
return [{ json: { enviadas: lote.length } }]
`

const WEBHOOK =
  COMUM +
  `
// Tudo o que o Evolution manda (mensagens, status, conexão) chega aqui.
const b = $json.body || $json
const evento = String(b.event || '').toLowerCase().replace(/_/g, '.')
const d = b.data || {}

// Número do contato: em conversas com LID, o telefone vem em senderPn/remoteJidAlt.
function numeroDe(key) {
  const jids = [key.remoteJid, key.senderPn, key.remoteJidAlt, key.participantAlt].filter(Boolean)
  const pessoal = jids.find((j) => j.endsWith('@s.whatsapp.net'))
  return pessoal ? pessoal.split('@')[0] : null
}

function textoDe(msg) {
  if (!msg) return { texto: '', tipo: 'texto' }
  if (msg.conversation) return { texto: msg.conversation, tipo: 'texto' }
  if (msg.extendedTextMessage) return { texto: msg.extendedTextMessage.text || '', tipo: 'texto' }
  if (msg.imageMessage) return { texto: '[imagem] ' + (msg.imageMessage.caption || ''), tipo: 'midia' }
  if (msg.videoMessage) return { texto: '[vídeo] ' + (msg.videoMessage.caption || ''), tipo: 'midia' }
  if (msg.audioMessage) return { texto: '[áudio]', tipo: 'midia' }
  if (msg.documentMessage) return { texto: '[documento] ' + (msg.documentMessage.fileName || ''), tipo: 'midia' }
  if (msg.stickerMessage) return { texto: '[figurinha]', tipo: 'midia' }
  if (msg.locationMessage) return { texto: '[localização]', tipo: 'midia' }
  if (msg.contactMessage) return { texto: '[contato] ' + (msg.contactMessage.displayName || ''), tipo: 'midia' }
  return null // reação, protocolo, enquete etc.: ignora
}

// Grupo "Tarefas": mensagens com autor; PDFs e imagens vão para o bucket.
const GRUPO = $env.EVOLUTION_GRUPO_TAREFAS || ''

async function baixarMidia(m) {
  const msg = m.message || {}
  const doc = msg.documentMessage || (msg.documentWithCaptionMessage && msg.documentWithCaptionMessage.message && msg.documentWithCaptionMessage.message.documentMessage)
  const img = msg.imageMessage
  if (!doc && !img) return null
  const nome = (doc && doc.fileName) || (img ? 'imagem.jpg' : 'documento.pdf')
  if (!/\.(pdf|jpe?g|png)$/i.test(nome)) return null
  const r = await http({
    method: 'POST',
    url: EVO + '/chat/getBase64FromMediaMessage/' + INSTANCIA,
    headers: { apikey: EVO_CHAVE, 'Content-Type': 'application/json' },
    body: { message: { key: m.key }, convertToMp4: false },
    json: true,
    timeout: 60000
  })
  if (!r || !r.base64) return null
  const seguro = nome.normalize('NFD').replace(/[^A-Za-z0-9.-]+/g, '-').slice(-80)
  const caminho = 'grupo/' + m.key.id + '/' + seguro
  await http({
    method: 'POST',
    url: SUPA + '/storage/v1/object/whatsapp-midia/' + caminho,
    headers: {
      apikey: CHAVE,
      Authorization: 'Bearer ' + CHAVE,
      'Content-Type': r.mimetype || (/\.pdf$/i.test(nome) ? 'application/pdf' : 'image/jpeg'),
      'x-upsert': 'true'
    },
    body: Buffer.from(r.base64, 'base64'),
    json: false
  })
  return { caminho, nome }
}

if (evento === 'messages.upsert') {
  for (const m of Array.isArray(d) ? d : [d]) {
    const key = m.key || {}
    if (key.id && GRUPO && key.remoteJid === GRUPO) {
      const conteudo = textoDe(m.message)
      let midia = null
      try { midia = await baixarMidia(m) } catch (e) { midia = null }
      if (!conteudo && !midia) continue
      await rpc('whatsapp_receber_grupo', {
        p_grupo: GRUPO,
        p_nome_grupo: 'Tarefas',
        p_autor: key.fromMe ? 'Esteira' : (m.pushName || null),
        p_texto: ((conteudo && conteudo.texto) || (midia ? '[documento] ' + midia.nome : '')).trim(),
        p_wa_id: key.id,
        p_tipo: midia ? 'midia' : (conteudo ? conteudo.tipo : 'texto'),
        p_quando: m.messageTimestamp ? new Date(Number(m.messageTimestamp) * 1000).toISOString() : null,
        p_midia_caminho: midia ? midia.caminho : null,
        p_midia_nome: midia ? midia.nome : null,
        p_saida: !!key.fromMe
      })
      continue
    }
    if (!key.id || (key.remoteJid || '').endsWith('@g.us') || key.remoteJid === 'status@broadcast') continue
    const numero = numeroDe(key)
    const conteudo = textoDe(m.message)
    if (!numero || !conteudo) continue
    // Enviada pela Esteira: o envio grava o wa_id logo depois; espera um pouco
    // para não duplicar. Se não aparecer, foi digitada no celular.
    if (key.fromMe) await esperar(6000)
    await rpc('whatsapp_receber', {
      p_whatsapp: numero,
      p_texto: conteudo.texto.trim(),
      p_wa_id: key.id,
      p_nome: m.pushName || null,
      p_tipo: conteudo.tipo,
      p_quando: m.messageTimestamp ? new Date(Number(m.messageTimestamp) * 1000).toISOString() : null,
      p_saida: !!key.fromMe
    })
  }
} else if (evento === 'messages.update') {
  const STATUS = { SERVER_ACK: 'enviada', DELIVERY_ACK: 'entregue', READ: 'lida', PLAYED: 'lida' }
  for (const u of Array.isArray(d) ? d : [d]) {
    const id = u.keyId || (u.key && u.key.id) || u.messageId
    const status = STATUS[String(u.status || (u.update && u.update.status) || '').toUpperCase()]
    if (id && status) await rpc('whatsapp_atualizar_status', { p_wa_id: id, p_status: status })
  }
} else if (evento === 'connection.update') {
  await rpc('whatsapp_conexao', {
    p_conectado: d.state === 'open',
    p_numero: d.wuid ? String(d.wuid).split('@')[0].split(':')[0] : null
  })
}
return [{ json: { ok: true, evento } }]
`

const CONEXAO =
  COMUM +
  `
// A cada minuto avisa a Esteira se o chip está conectado. Se este PC desligar,
// a Esteira percebe pela hora da última atualização.
let conectado = false
let numero = null
try {
  const r = await http({ method: 'GET', url: EVO + '/instance/connectionState/' + INSTANCIA, headers: { apikey: EVO_CHAVE }, json: true, timeout: 10000 })
  conectado = !!(r && r.instance && r.instance.state === 'open')
  if (conectado) {
    const lista = await http({ method: 'GET', url: EVO + '/instance/fetchInstances?instanceName=' + INSTANCIA, headers: { apikey: EVO_CHAVE }, json: true, timeout: 10000 })
    const inst = Array.isArray(lista) ? lista[0] : null
    const dono = inst && (inst.ownerJid || inst.owner)
    if (dono) numero = String(dono).split('@')[0]
  }
} catch (e) {
  conectado = false
}
await rpc('whatsapp_conexao', { p_conectado: conectado, p_numero: numero })
return [{ json: { conectado } }]
`

const codigo = (nome, js, pos) => ({
  parameters: { mode: 'runOnceForAllItems', jsCode: js },
  name: nome,
  type: 'n8n-nodes-base.code',
  typeVersion: 2,
  position: pos
})
const agenda = (segundos) => ({
  parameters: { rule: { interval: [{ field: 'seconds', secondsInterval: segundos }] } },
  name: 'A cada ' + segundos + ' s',
  type: 'n8n-nodes-base.scheduleTrigger',
  typeVersion: 1.2,
  position: [0, 0]
})
const fluxo = (nome, nos) => ({
  name: nome,
  nodes: nos,
  connections: { [nos[0].name]: { main: [[{ node: nos[1].name, type: 'main', index: 0 }]] } },
  active: false,
  settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none' },
  pinData: {}
})

const fluxos = {
  '1-enviar-pendentes.json': fluxo('Esteira · Enviar pendentes', [agenda(20), codigo('Enviar pelo Evolution', ENVIAR, [240, 0])]),
  '2-receber-evolution.json': fluxo('Esteira · Receber do Evolution', [
    {
      parameters: { httpMethod: 'POST', path: 'evolution', responseMode: 'onReceived', options: {} },
      name: 'Webhook do Evolution',
      type: 'n8n-nodes-base.webhook',
      typeVersion: 2,
      position: [0, 0],
      webhookId: 'esteira-evolution'
    },
    codigo('Gravar na Esteira', WEBHOOK, [240, 0])
  ]),
  '3-conexao.json': fluxo('Esteira · Status da conexão', [agenda(60), codigo('Conferir conexão', CONEXAO, [240, 0])])
}

// Confere a sintaxe do JS de cada nó (como corpo de função assíncrona).
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
for (const js of [ENVIAR, WEBHOOK, CONEXAO]) new AsyncFunction('$env', '$json', js)

for (const [arquivo, conteudo] of Object.entries(fluxos)) {
  writeFileSync(join(destino, arquivo), JSON.stringify(conteudo, null, 2) + '\n')
}
console.log('Workflows gerados em', destino)
