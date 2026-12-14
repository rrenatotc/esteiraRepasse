// Entrar ou criar a própria conta. A conta nova nasce inativa e o repasse
// libera em Usuários (sem e-mail por enquanto). A sessão fica lembrada.
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from '@renderer/app/auth'
import { AvisoSemRede } from '@renderer/app/Layout'
import logo from '@renderer/assets/logo-carburgo.png'
import { Button, Girando } from '@renderer/components/ui/button'
import { Campo, Input } from '@renderer/components/ui/campo'
import { useOnline } from '@renderer/hooks/useOnline'
import { mensagemErro } from '@renderer/lib/erros'
import { supabase, supabaseConfigurado } from '@renderer/lib/supabase'
import { cn } from '@renderer/lib/utils'

const SENHA_MINIMA = 8

const schemaEntrar = z.object({
  email: z.string().trim().email('Digite um e-mail válido.'),
  senha: z.string().min(1, 'Digite sua senha.')
})

const schemaCriar = z
  .object({
    nome: z.string().trim().min(3, 'Digite seu nome completo.'),
    email: z.string().trim().email('Digite um e-mail válido.'),
    loja: z.string().min(1, 'Escolha sua loja.'),
    senha: z.string().min(SENHA_MINIMA, `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`),
    confirmar: z.string()
  })
  .refine((d) => d.senha === d.confirmar, { path: ['confirmar'], message: 'As senhas não são iguais.' })

type Modo = 'entrar' | 'criar'

async function lojasParaCadastro(): Promise<{ codigo: string; nome: string }[]> {
  const { data, error } = await supabase.rpc('lojas_para_cadastro')
  if (error) throw error
  return data ?? []
}

/** Traduz os erros do Supabase Auth que aparecem nestas telas. */
export function erroDeAcesso(erro: { message?: string; code?: string } | null): string {
  const m = `${erro?.code ?? ''} ${erro?.message ?? ''}`.toLowerCase()
  if (m.includes('invalid login credentials') || m.includes('invalid_credentials')) return 'E-mail ou senha incorretos.'
  if (m.includes('already registered') || m.includes('user_already_exists'))
    return 'Já existe uma conta com este e-mail. Entre com ela ou peça ao repasse para redefinir a senha.'
  if (m.includes('signups not allowed') || m.includes('signup_disabled'))
    return 'O cadastro ainda não foi liberado no servidor. Fale com o repasse.'
  if (m.includes('weak_password') || m.includes('password should'))
    return `Senha fraca. Use pelo menos ${SENHA_MINIMA} caracteres, misturando letras e números.`
  if (m.includes('rate limit') || m.includes('over_request_rate_limit')) return 'Muitas tentativas. Espere um minuto e tente de novo.'
  return mensagemErro(erro)
}

export function Entrar(): React.JSX.Element {
  const { sessao } = useAuth()
  const local = useLocation()
  const [modo, setModo] = useState<Modo>('entrar')

  const destino = (local.state as { de?: string } | null)?.de ?? '/app'
  if (sessao) return <Navigate to={destino} replace />

  return (
    <div className="flex min-h-full flex-col bg-white">
      <AvisoSemRede />
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[1fr_520px]">
        <aside className="hidden flex-col items-center justify-center bg-nevoa lg:flex">
          <img src={logo} alt="Carburgo" draggable={false} className="w-[300px] select-none mix-blend-multiply" />
          <p className="mt-2 text-[15px] text-suave">Esteira do Repasse</p>
        </aside>

        <main className="flex flex-col justify-center px-10 py-12 sm:px-16">
          <div className="mx-auto w-full max-w-[380px] animate-surgir">
            <img src={logo} alt="" className="mx-auto mb-6 w-[120px] lg:hidden" />
            <div className="mb-8 inline-flex rounded-full border border-linha bg-white p-1" role="tablist">
              {(['entrar', 'criar'] as const).map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={modo === m}
                  onClick={() => setModo(m)}
                  className={cn(
                    'h-9 rounded-full px-5 text-[14px] font-semibold transition-colors',
                    modo === m ? 'bg-vw text-white' : 'text-suave hover:text-vw'
                  )}
                >
                  {m === 'entrar' ? 'Entrar' : 'Criar conta'}
                </button>
              ))}
            </div>

            {!supabaseConfigurado && (
              <p role="alert" className="mb-6 rounded-xl bg-erro-fundo px-4 py-3 text-[13px] text-erro">
                O app ainda não está ligado ao servidor. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo
                .env e gere o app de novo.
              </p>
            )}

            {modo === 'entrar' ? <FormEntrar destino={destino} /> : <FormCriar aoCriar={() => setModo('entrar')} />}

            <p className="mt-8 text-[13px] text-suave">
              <Link to="/" className="font-semibold text-vw-acao underline-offset-2 hover:underline">
                Consultar uma placa sem entrar
              </Link>
            </p>
          </div>
        </main>
      </div>
    </div>
  )
}

function FormEntrar({ destino }: { destino: string }): React.JSX.Element {
  const navegar = useNavigate()
  const online = useOnline()
  const [erro, setErro] = useState<string | null>(null)
  const form = useForm<z.infer<typeof schemaEntrar>>({
    resolver: zodResolver(schemaEntrar),
    defaultValues: { email: '', senha: '' }
  })

  const entrar = form.handleSubmit(async ({ email, senha }) => {
    setErro(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) setErro(erroDeAcesso(error))
    else navegar(destino, { replace: true })
  })

  return (
    <>
      <h1 className="text-[28px] font-semibold text-vw">Bem-vindo de volta</h1>
      <p className="mt-2 mb-7 text-suave">Seu acesso fica lembrado neste computador.</p>
      <form onSubmit={(e) => void entrar(e)} className="flex flex-col gap-4" noValidate>
        <Campo rotulo="E-mail corporativo" erro={form.formState.errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="username" autoFocus {...form.register('email')} />}
        </Campo>
        <Campo rotulo="Senha" erro={form.formState.errors.senha?.message}>
          {(p) => <Input {...p} type="password" autoComplete="current-password" {...form.register('senha')} />}
        </Campo>
        {erro && (
          <p role="alert" className="rounded-xl bg-erro-fundo px-4 py-2.5 text-[13px] text-erro">
            {erro}
          </p>
        )}
        <Button type="submit" tamanho="lg" className="mt-2" disabled={form.formState.isSubmitting || !online || !supabaseConfigurado}>
          {form.formState.isSubmitting && <Girando />}
          {form.formState.isSubmitting ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      <p className="mt-5 text-[13px] text-suave">Esqueceu a senha? Peça ao repasse uma senha provisória.</p>
    </>
  )
}

function FormCriar({ aoCriar }: { aoCriar: () => void }): React.JSX.Element {
  const online = useOnline()
  const [erro, setErro] = useState<string | null>(null)
  const lojas = useQuery({ queryKey: ['lojas', 'cadastro'], queryFn: lojasParaCadastro, staleTime: Infinity, enabled: supabaseConfigurado })
  const form = useForm<z.infer<typeof schemaCriar>>({
    resolver: zodResolver(schemaCriar),
    defaultValues: { nome: '', email: '', loja: '', senha: '', confirmar: '' }
  })

  const criar = form.handleSubmit(async ({ nome, email, loja, senha }) => {
    setErro(null)
    const { data, error } = await supabase.auth.signUp({
      email,
      password: senha,
      options: { data: { nome: nome.trim(), loja } }
    })
    if (error) return setErro(erroDeAcesso(error))
    // Sem confirmação por e-mail o signUp já devolve a sessão; a tela de
    // "aguardando liberação" aparece sozinha. Se o servidor exigir e-mail,
    // volta para Entrar com o aviso.
    if (!data.session) aoCriar()
  })

  return (
    <>
      <h1 className="text-[28px] font-semibold text-vw">Criar sua conta</h1>
      <p className="mt-2 mb-7 text-suave">Use seu e-mail corporativo. O repasse libera seu acesso.</p>
      <form onSubmit={(e) => void criar(e)} className="flex flex-col gap-4" noValidate>
        <Campo rotulo="Nome completo" erro={form.formState.errors.nome?.message}>
          {(p) => <Input {...p} autoComplete="name" autoFocus {...form.register('nome')} />}
        </Campo>
        <Campo rotulo="E-mail corporativo" erro={form.formState.errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="username" placeholder="nome@carburgo.com.br" {...form.register('email')} />}
        </Campo>
        <Campo rotulo="Sua loja" erro={form.formState.errors.loja?.message}>
          {(p) => (
            <select
              {...p}
              {...form.register('loja')}
              className="h-10 w-full rounded-xl border border-linha bg-superficie px-3 text-tinta focus-visible:border-vw-acao focus-visible:outline-none"
            >
              <option value="">{lojas.isPending ? 'Carregando lojas…' : 'Escolha…'}</option>
              {lojas.data?.map((l) => (
                <option key={l.codigo} value={l.codigo}>
                  {l.codigo} {l.nome}
                </option>
              ))}
            </select>
          )}
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Senha" erro={form.formState.errors.senha?.message}>
            {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('senha')} />}
          </Campo>
          <Campo rotulo="Repita a senha" erro={form.formState.errors.confirmar?.message}>
            {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('confirmar')} />}
          </Campo>
        </div>
        {erro && (
          <p role="alert" className="rounded-xl bg-erro-fundo px-4 py-2.5 text-[13px] text-erro">
            {erro}
          </p>
        )}
        <Button type="submit" tamanho="lg" className="mt-2" disabled={form.formState.isSubmitting || !online || !supabaseConfigurado}>
          {form.formState.isSubmitting && <Girando />}
          {form.formState.isSubmitting ? 'Criando…' : 'Criar conta'}
        </Button>
      </form>
    </>
  )
}
