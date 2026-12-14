// Edge Function redefinir-senha: o repasse gera uma senha provisória para um
// usuário que esqueceu a dele. No próximo login o app obriga a trocar
// (user_metadata.trocar_senha). Sem envio de e-mail por enquanto.
// POST { usuario: uuid } → { senha: 'Provisoria-XXXX-XXXX' }
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

function responder(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } })
}

// Sem letras/números parecidos (0/O, 1/l/I) para ditar por telefone.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
function senhaProvisoria(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  const s = Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join('')
  return `Provisoria-${s.slice(0, 4)}-${s.slice(4)}`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder(405, { erro: 'Use POST.' })

  // Quem chama precisa ser repasse ativo.
  const chamador = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }
  })
  const { data: papel } = await chamador.rpc('papel_atual')
  if (papel !== 'repasse') return responder(403, { erro: 'Só o repasse pode redefinir senhas.' })
  const { data: eu } = await chamador.auth.getUser()

  let usuario: unknown
  try {
    usuario = (await req.json())?.usuario
  } catch {
    return responder(400, { erro: 'Corpo inválido.' })
  }
  if (typeof usuario !== 'string' || !/^[0-9a-f-]{36}$/i.test(usuario)) return responder(400, { erro: 'Usuário inválido.' })
  if (usuario === eu.user?.id) return responder(400, { erro: 'Para trocar a sua própria senha, use Ajustes.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: alvo, error: erroBusca } = await admin.auth.admin.getUserById(usuario)
  if (erroBusca || !alvo.user) return responder(404, { erro: 'Usuário não encontrado.' })

  const senha = senhaProvisoria()
  const { error } = await admin.auth.admin.updateUserById(usuario, {
    password: senha,
    user_metadata: { ...alvo.user.user_metadata, trocar_senha: true }
  })
  if (error) return responder(500, { erro: 'Não foi possível redefinir a senha. Tente de novo.' })

  console.log(`senha redefinida: usuario=${usuario} por=${eu.user?.id}`)
  return responder(200, { senha })
})
