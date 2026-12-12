// PM2: mantém n8n e Evolution rodando e os religa se caírem.
// Lê o .env desta pasta (veja .env.example). Tudo escuta só em 127.0.0.1:
// nada fica exposto na internet.
const { readFileSync, existsSync } = require('node:fs')
const { join } = require('node:path')

const PASTA = __dirname
const env = {}
if (existsSync(join(PASTA, '.env'))) {
  for (const linha of readFileSync(join(PASTA, '.env'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linha)
    if (m) env[m[1]] = m[2]
  }
}

module.exports = {
  apps: [
    {
      name: 'evolution',
      cwd: join(PASTA, 'evolution-api'),
      script: 'dist/main.js',
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        SERVER_TYPE: 'http',
        SERVER_PORT: '8080',
        SERVER_URL: 'http://127.0.0.1:8080',
        AUTHENTICATION_API_KEY: env.EVOLUTION_API_KEY,
        DATABASE_PROVIDER: 'postgresql',
        DATABASE_CONNECTION_URI: env.EVOLUTION_DATABASE_URL,
        DATABASE_CONNECTION_CLIENT_NAME: 'esteira_repasse',
        // Guarda só o necessário: o histórico que importa fica nas tabelas da Esteira.
        DATABASE_SAVE_DATA_INSTANCE: 'true',
        DATABASE_SAVE_DATA_NEW_MESSAGE: 'false',
        DATABASE_SAVE_MESSAGE_UPDATE: 'false',
        DATABASE_SAVE_DATA_CONTACTS: 'false',
        DATABASE_SAVE_DATA_CHATS: 'false',
        DATABASE_SAVE_DATA_HISTORIC: 'false',
        CACHE_REDIS_ENABLED: 'false',
        CACHE_LOCAL_ENABLED: 'true',
        DEL_INSTANCE: 'false',
        LOG_LEVEL: 'ERROR,WARN,INFO',
        LOG_BAILEYS: 'warn',
        CONFIG_SESSION_PHONE_CLIENT: 'Esteira do Repasse',
        CONFIG_SESSION_PHONE_NAME: 'Chrome',
        WEBHOOK_GLOBAL_ENABLED: 'true',
        WEBHOOK_GLOBAL_URL: 'http://127.0.0.1:5678/webhook/evolution',
        WEBHOOK_GLOBAL_WEBHOOK_BY_EVENTS: 'false',
        WEBHOOK_EVENTS_MESSAGES_UPSERT: 'true',
        WEBHOOK_EVENTS_MESSAGES_UPDATE: 'true',
        WEBHOOK_EVENTS_CONNECTION_UPDATE: 'true',
        QRCODE_LIMIT: '30'
      }
    },
    {
      name: 'n8n',
      script: join(PASTA, 'node_modules', 'n8n', 'bin', 'n8n'),
      args: 'start',
      max_memory_restart: '600M',
      env: {
        N8N_HOST: '127.0.0.1',
        N8N_LISTEN_ADDRESS: '127.0.0.1',
        N8N_PORT: '5678',
        N8N_PROTOCOL: 'http',
        WEBHOOK_URL: 'http://127.0.0.1:5678/',
        N8N_USER_FOLDER: join(PASTA, 'dados-n8n'),
        N8N_DIAGNOSTICS_ENABLED: 'false',
        N8N_VERSION_NOTIFICATIONS_ENABLED: 'false',
        N8N_PERSONALIZATION_ENABLED: 'false',
        N8N_RUNNERS_ENABLED: 'true',
        // Os workflows leem a configuração abaixo com $env.
        N8N_BLOCK_ENV_ACCESS_IN_NODE: 'false',
        // Guarda só execuções com erro, e por 7 dias: não enche o disco.
        EXECUTIONS_DATA_SAVE_ON_SUCCESS: 'none',
        EXECUTIONS_DATA_SAVE_ON_ERROR: 'all',
        EXECUTIONS_DATA_PRUNE: 'true',
        EXECUTIONS_DATA_MAX_AGE: '168',
        GENERIC_TIMEZONE: 'America/Sao_Paulo',
        TZ: 'America/Sao_Paulo',
        SUPABASE_URL: env.SUPABASE_URL,
        SUPABASE_SERVICE_KEY: env.SUPABASE_SERVICE_KEY,
        EVOLUTION_URL: 'http://127.0.0.1:8080',
        EVOLUTION_API_KEY: env.EVOLUTION_API_KEY,
        EVOLUTION_INSTANCIA: env.EVOLUTION_INSTANCIA || 'repasse',
        // Grupo do WhatsApp mostrado na Esteira (ATPVs chegam por ele).
        EVOLUTION_GRUPO_TAREFAS: env.EVOLUTION_GRUPO_TAREFAS || ''
      }
    }
  ]
}
