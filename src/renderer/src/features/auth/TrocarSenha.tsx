// Trocar a própria senha. Usada em Ajustes e, obrigatória, depois de uma
// senha provisória dada pelo repasse (user_metadata.trocar_senha).
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button, Girando } from '@renderer/components/ui/button'
import { Campo, Input } from '@renderer/components/ui/campo'
import { supabase } from '@renderer/lib/supabase'
import { erroDeAcesso } from './Entrar'

const schema = z
  .object({
    senha: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.'),
    confirmar: z.string()
  })
  .refine((d) => d.senha === d.confirmar, { path: ['confirmar'], message: 'As senhas não são iguais.' })

export function FormTrocarSenha({ aoConcluir }: { aoConcluir?: () => void }): React.JSX.Element {
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { senha: '', confirmar: '' } })

  const salvar = form.handleSubmit(async ({ senha }) => {
    setErro(null)
    setOk(false)
    const { error } = await supabase.auth.updateUser({ password: senha, data: { trocar_senha: false } })
    if (error) return setErro(erroDeAcesso(error))
    form.reset()
    setOk(true)
    aoConcluir?.()
  })

  return (
    <form onSubmit={(e) => void salvar(e)} className="flex flex-col gap-4" noValidate>
      <Campo rotulo="Nova senha" erro={form.formState.errors.senha?.message}>
        {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('senha')} />}
      </Campo>
      <Campo rotulo="Repita a nova senha" erro={form.formState.errors.confirmar?.message}>
        {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('confirmar')} />}
      </Campo>
      {erro && (
        <p role="alert" className="rounded-xl bg-erro-fundo px-4 py-2.5 text-[13px] text-erro">
          {erro}
        </p>
      )}
      {ok && (
        <p role="status" className="rounded-xl bg-ok-fundo px-4 py-2.5 text-[13px] text-ok">
          Senha trocada.
        </p>
      )}
      <div>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Girando />}
          Salvar nova senha
        </Button>
      </div>
    </form>
  )
}
