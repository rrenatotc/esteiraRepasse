// Usuários: leitura de perfis, mesa de avaliação e senha provisória.
import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js'
import type { Perfil } from '@shared/tipos'
import { supabase } from '@renderer/lib/supabase'

export async function listarPerfis(): Promise<Perfil[]> {
  const { data, error } = await supabase.from('perfis').select('*').order('ativo').order('nome')
  if (error) throw error
  return data
}

/** Ids de quem aprova linkagens (a "mesa de avaliação"). RLS: repasse e gestor veem todos. */
export async function listarMesaAvaliacao(): Promise<Set<string>> {
  const { data, error } = await supabase.from('linkagem_aprovadores').select('user_id')
  if (error) throw error
  return new Set(data.map((a) => a.user_id))
}

export async function liberarAcesso(id: string): Promise<void> {
  const { error } = await supabase.from('perfis').update({ ativo: true }).eq('id', id)
  if (error) throw error
}

/**
 * Pede à Edge Function `redefinir-senha` uma senha provisória para outro
 * usuário. No próximo login ele é obrigado a criar uma senha nova.
 */
export async function redefinirSenha(usuario: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ senha?: string; erro?: string }>(
    'redefinir-senha',
    {
      body: { usuario }
    }
  )
  if (!error && data?.senha) return data.senha
  throw new Error(await mensagemRedefinir(error))
}

async function mensagemRedefinir(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const resposta = error.context as Response
    const corpo = (await resposta.json().catch(() => null)) as { erro?: string } | null
    // A função responde { erro } em português; sem isso, o 404 é do próprio Supabase.
    if (corpo?.erro) return corpo.erro
    if (resposta.status === 404) return 'A função ainda não foi publicada no servidor.'
    if (resposta.status === 401 || resposta.status === 403)
      return 'Só o repasse pode redefinir senhas.'
    return 'Não foi possível redefinir a senha agora. Tente de novo em instantes.'
  }
  if (error instanceof FunctionsRelayError)
    return 'O servidor não respondeu. Tente de novo em instantes.'
  if (error instanceof FunctionsFetchError) {
    return navigator.onLine
      ? 'A função ainda não foi publicada no servidor.'
      : 'Sem conexão com a internet. Verifique a rede e tente de novo.'
  }
  return 'Não foi possível redefinir a senha agora. Tente de novo em instantes.'
}
