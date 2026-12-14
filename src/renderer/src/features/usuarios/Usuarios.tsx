// RF16: usuários. Cada pessoa cria o próprio acesso no app (Entrar → Criar
// conta, com e-mail corporativo, senha e loja) e nasce inativa como vendedor.
// Aqui o repasse só libera (um clique), ajusta papel e loja e, se alguém
// esquecer a senha, gera uma senha provisória.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, KeyRound, UserCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PapelUsuario, Perfil } from '@shared/tipos'
import { useAuth } from '@renderer/app/auth'
import { Pagina } from '@renderer/components/Pagina'
import { Button, Girando } from '@renderer/components/ui/button'
import { Campo, Input } from '@renderer/components/ui/campo'
import { listarLojas } from '@renderer/features/vendas/api'
import { Mensagem, Selecao } from '@renderer/features/vendas/componentes'
import { useOnline } from '@renderer/hooks/useOnline'
import { mensagemErro } from '@renderer/lib/erros'
import { supabase } from '@renderer/lib/supabase'
import { cn } from '@renderer/lib/utils'
import { liberarAcesso, listarMesaAvaliacao, listarPerfis, redefinirSenha } from './api'

const PAPEIS: Record<PapelUsuario, string> = {
  vendedor: 'Vendedor',
  repasse: 'Repasse',
  documentos: 'Documentos',
  gestor: 'Gestor'
}

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/)
  return (
    (
      (partes[0]?.[0] ?? '') + (partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '')
    ).toUpperCase() || '?'
  )
}

function Avatar({ nome, apagado }: { nome: string; apagado?: boolean }): React.JSX.Element {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-semibold',
        apagado ? 'bg-nevoa text-suave' : 'bg-vw text-white'
      )}
    >
      {iniciais(nome)}
    </span>
  )
}

function SeloMesa(): React.JSX.Element {
  return (
    <span className="inline-flex h-5 items-center rounded-full bg-vw-claro/15 px-2 text-[11px] font-semibold text-vw">
      Mesa de avaliação
    </span>
  )
}

/** Contas criadas no app que ainda esperam o repasse liberar. */
function AguardandoLiberacao({
  pendentes,
  loja,
  onEditar
}: {
  pendentes: Perfil[]
  loja: (id: number | null) => string
  onEditar: (id: string) => void
}): React.JSX.Element | null {
  const online = useOnline()
  const queryClient = useQueryClient()
  const liberar = useMutation({
    mutationFn: liberarAcesso,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['usuarios'] })
  })
  if (pendentes.length === 0) return null

  return (
    <section
      className="cartao mb-6 overflow-hidden border-vw-acao/30"
      aria-labelledby="titulo-pendentes"
    >
      <header className="flex items-center gap-3 border-b border-linha bg-[#eef3fd] px-5 py-3.5">
        <UserCheck className="size-5 text-vw-acao" aria-hidden />
        <div>
          <h2 id="titulo-pendentes" className="text-[15px] font-semibold text-vw">
            Aguardando liberação
            <span className="ml-2 inline-grid h-5 min-w-5 place-items-center rounded-full bg-vw-acao px-1.5 text-[11px] text-white numeros">
              {pendentes.length}
            </span>
          </h2>
          <p className="text-[13px] text-suave">
            Pessoas que criaram a conta no app. Confira o e-mail e a loja e libere.
          </p>
        </div>
      </header>
      <ul>
        {pendentes.map((p) => {
          const semLoja = p.papel === 'vendedor' && p.loja_id === null
          const liberando = liberar.isPending && liberar.variables === p.id
          return (
            <li
              key={p.id}
              className="flex items-center gap-4 border-b border-linha px-5 py-3 last:border-0"
            >
              <Avatar nome={p.nome} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-vw">{p.nome}</p>
                <p className="truncate text-[13px] text-suave">{p.email}</p>
              </div>
              <div className="w-[180px] shrink-0 text-[13px]">
                <span className="block text-[11px] font-semibold tracking-wide text-suave uppercase">
                  Loja escolhida
                </span>
                <span className={cn('truncate', semLoja && 'text-alerta-parado')}>
                  {semLoja ? 'Não informou' : loja(p.loja_id)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button variante="fantasma" tamanho="sm" onClick={() => onEditar(p.id)}>
                  Editar
                </Button>
                <Button
                  tamanho="sm"
                  disabled={!online || semLoja || liberar.isPending}
                  title={semLoja ? 'Defina a loja em Editar antes de liberar.' : undefined}
                  onClick={() => liberar.mutate(p.id)}
                >
                  {liberando ? (
                    <Girando className="h-3.5 w-3.5" />
                  ) : (
                    <Check className="size-3.5" aria-hidden />
                  )}
                  Liberar
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
      {liberar.isError && (
        <div className="border-t border-linha px-5 py-3">
          <Mensagem tom="erro">{mensagemErro(liberar.error)}</Mensagem>
        </div>
      )}
    </section>
  )
}

function SenhaProvisoria({
  nome,
  senha,
  onFechar
}: {
  nome: string
  senha: string
  onFechar: () => void
}): React.JSX.Element {
  const [copiada, setCopiada] = useState(false)
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onFechar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [onFechar])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-vw/40 p-6" onClick={onFechar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-senha"
        className="cartao animate-surgir w-full max-w-[440px] p-7 shadow-[0_24px_60px_-20px_rgba(0,30,80,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="grid size-11 place-items-center rounded-full bg-nevoa text-vw-acao">
          <KeyRound className="size-5" aria-hidden />
        </span>
        <h2 id="titulo-senha" className="mt-4 text-[20px] font-semibold text-vw">
          Senha provisória de {nome}
        </h2>
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-linha bg-nevoa px-4 py-3">
          <code className="flex-1 font-mono text-[18px] font-semibold tracking-wide text-vw select-all">
            {senha}
          </code>
          <Button
            variante="secundario"
            tamanho="sm"
            onClick={() => {
              void navigator.clipboard.writeText(senha).then(() => setCopiada(true))
            }}
          >
            {copiada ? (
              <Check className="size-3.5" aria-hidden />
            ) : (
              <Copy className="size-3.5" aria-hidden />
            )}
            {copiada ? 'Copiada' : 'Copiar'}
          </Button>
        </div>
        <p className="mt-3 text-[13px] text-suave">
          Passe esta senha ao usuário. No próximo login ele vai criar uma senha nova.
        </p>
        <div className="mt-6 flex justify-end">
          <Button autoFocus onClick={onFechar}>
            Pronto
          </Button>
        </div>
      </div>
    </div>
  )
}

function Edicao({
  perfil,
  ehVoce,
  naMesa,
  onSalvo
}: {
  perfil: Perfil
  ehVoce: boolean
  naMesa: boolean
  onSalvo: () => void
}): React.JSX.Element {
  const online = useOnline()
  const lojas = useQuery({
    queryKey: ['lojas', 'ativas'],
    queryFn: listarLojas,
    staleTime: Infinity
  })
  const [form, setForm] = useState({
    nome: perfil.nome,
    papel: perfil.papel,
    loja_id: perfil.loja_id,
    ativo: perfil.ativo
  })
  const [senha, setSenha] = useState<string | null>(null)
  useEffect(
    () =>
      setForm({
        nome: perfil.nome,
        papel: perfil.papel,
        loja_id: perfil.loja_id,
        ativo: perfil.ativo
      }),
    [perfil]
  )
  const salvar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('perfis')
        .update({
          nome: form.nome.trim(),
          papel: form.papel,
          loja_id: form.loja_id,
          ativo: form.ativo
        })
        .eq('id', perfil.id)
      if (error) throw error
    },
    onSuccess: onSalvo
  })
  const redefinir = useMutation({
    mutationFn: () => redefinirSenha(perfil.id),
    onSuccess: setSenha
  })
  const alterado =
    form.nome !== perfil.nome ||
    form.papel !== perfil.papel ||
    form.loja_id !== perfil.loja_id ||
    form.ativo !== perfil.ativo
  const semLoja = form.papel === 'vendedor' && form.loja_id === null

  return (
    <>
      <form
        key={perfil.id}
        className="animate-surgir flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (form.nome.trim()) salvar.mutate()
        }}
      >
        <div className="flex items-center gap-3">
          <Avatar nome={perfil.nome} apagado={!perfil.ativo} />
          <div className="min-w-0">
            <h2 className="truncate text-[17px] font-semibold text-vw">{perfil.nome}</h2>
            <p className="truncate text-[13px] text-suave">{perfil.email}</p>
          </div>
        </div>
        {naMesa && (
          <div>
            <SeloMesa />
          </div>
        )}
        {!perfil.ativo && (
          <Mensagem tom="info">
            Conta criada e ainda não liberada. Confira papel e loja e marque como ativo.
          </Mensagem>
        )}
        <Campo rotulo="Nome">
          {(p) => (
            <Input
              {...p}
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
            />
          )}
        </Campo>
        <Campo rotulo="Papel" ajuda={ehVoce ? 'Você não pode mudar o próprio papel.' : undefined}>
          {(p) => (
            <Selecao
              {...p}
              disabled={ehVoce}
              value={form.papel}
              onChange={(e) => setForm({ ...form, papel: e.target.value as PapelUsuario })}
            >
              {Object.entries(PAPEIS).map(([v, r]) => (
                <option key={v} value={v}>
                  {r}
                </option>
              ))}
            </Selecao>
          )}
        </Campo>
        <Campo
          rotulo="Loja onde está lotado"
          erro={
            semLoja ? 'Vendedor precisa de uma loja (vira a loja padrão da proposta).' : undefined
          }
        >
          {(p) => (
            <Selecao
              {...p}
              value={form.loja_id ?? ''}
              onChange={(e) =>
                setForm({ ...form, loja_id: e.target.value ? Number(e.target.value) : null })
              }
            >
              <option value="">Sem loja</option>
              {lojas.data?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.codigo} {l.nome}
                </option>
              ))}
            </Selecao>
          )}
        </Campo>
        <label
          className={cn(
            'flex items-center gap-2.5 rounded-xl border border-linha px-3.5 py-2.5',
            ehVoce && 'opacity-60'
          )}
        >
          <input
            type="checkbox"
            className="size-4 accent-vw-acao"
            disabled={ehVoce}
            checked={form.ativo}
            onChange={(e) => setForm({ ...form, ativo: e.target.checked })}
          />
          <span className="font-medium">Acesso ativo</span>
        </label>
        {salvar.isError && <Mensagem tom="erro">{mensagemErro(salvar.error)}</Mensagem>}
        <div className="flex justify-end border-t border-linha pt-4">
          <Button
            type="submit"
            disabled={!alterado || semLoja || !form.nome.trim() || salvar.isPending || !online}
          >
            {salvar.isPending && <Girando />}
            {salvar.isPending ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        </div>
      </form>

      {!ehVoce && (
        <div className="mt-5 border-t border-linha pt-5">
          <h3 className="text-[14px] font-semibold text-vw">Esqueceu a senha?</h3>
          <p className="mt-1 text-[13px] text-suave">
            Gere uma senha provisória e passe para a pessoa. No próximo login ela cria uma senha
            nova.
          </p>
          <Button
            variante="secundario"
            className="mt-3"
            disabled={!online || redefinir.isPending}
            onClick={() => redefinir.mutate()}
          >
            {redefinir.isPending ? <Girando /> : <KeyRound className="size-4" aria-hidden />}
            Redefinir senha
          </Button>
          {redefinir.isError && (
            <div className="mt-3">
              <Mensagem tom="erro">{redefinir.error.message}</Mensagem>
            </div>
          )}
        </div>
      )}

      {senha && (
        <SenhaProvisoria nome={perfil.nome} senha={senha} onFechar={() => setSenha(null)} />
      )}
    </>
  )
}

export function Usuarios(): React.JSX.Element {
  const { perfil: eu } = useAuth()
  const queryClient = useQueryClient()
  const perfis = useQuery({ queryKey: ['usuarios'], queryFn: listarPerfis })
  const mesa = useQuery({ queryKey: ['usuarios', 'mesa-avaliacao'], queryFn: listarMesaAvaliacao })
  const lojas = useQuery({
    queryKey: ['lojas', 'ativas'],
    queryFn: listarLojas,
    staleTime: Infinity
  })
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const atual = perfis.data?.find((p) => p.id === selecionado) ?? null
  const pendentes = perfis.data?.filter((p) => !p.ativo) ?? []
  const loja = (id: number | null): string => {
    const l = lojas.data?.find((x) => x.id === id)
    return l ? `${l.codigo} ${l.nome}` : '—'
  }

  return (
    <Pagina
      titulo="Usuários"
      descricao="Cada pessoa cria a própria conta no app (Criar conta) e espera a liberação aqui. A senha é trocada em Ajustes."
    >
      <AguardandoLiberacao pendentes={pendentes} loja={loja} onEditar={setSelecionado} />
      <div className="grid grid-cols-[1fr_380px] gap-6">
        <div className="min-w-0">
          {perfis.isError && (
            <div className="mb-3">
              <Mensagem tom="erro">{mensagemErro(perfis.error)}</Mensagem>
            </div>
          )}
          <div className="cartao overflow-hidden">
            <div className="grid h-10 grid-cols-[minmax(0,1fr)_110px_minmax(0,0.8fr)_84px] items-center gap-3 border-b border-linha bg-nevoa px-4 text-[11px] font-semibold tracking-wide text-suave uppercase">
              <span>Pessoa</span>
              <span>Papel</span>
              <span>Loja</span>
              <span>Acesso</span>
            </div>
            {perfis.isPending && (
              <p className="flex items-center gap-2 px-4 py-6 text-suave">
                <Girando /> Carregando usuários…
              </p>
            )}
            <ul aria-label="Usuários">
              {perfis.data?.map((p) => (
                <li key={p.id} className="border-b border-linha last:border-0">
                  <button
                    onClick={() => setSelecionado(p.id)}
                    aria-current={p.id === selecionado}
                    className={cn(
                      'grid min-h-14 w-full grid-cols-[minmax(0,1fr)_110px_minmax(0,0.8fr)_84px] items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-nevoa',
                      p.id === selecionado &&
                        'bg-superficie-selecionada hover:bg-superficie-selecionada'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Avatar nome={p.nome} apagado={!p.ativo} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-vw">
                          {p.nome}
                          {p.id === eu?.id && (
                            <span className="font-normal text-suave"> (você)</span>
                          )}
                        </span>
                        <span className="block truncate text-[12px] text-suave">{p.email}</span>
                      </span>
                    </span>
                    <span className="flex flex-col items-start gap-1 text-[13px]">
                      {PAPEIS[p.papel]}
                      {mesa.data?.has(p.id) && <SeloMesa />}
                    </span>
                    <span className="truncate text-[13px] text-suave">{loja(p.loja_id)}</span>
                    <span
                      className={cn(
                        'inline-flex h-6 w-fit items-center rounded-full px-2.5 text-[12px] font-semibold',
                        p.ativo ? 'bg-ok-fundo text-ok' : 'bg-atencao-fundo text-atencao'
                      )}
                    >
                      {p.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <aside className="cartao self-start p-6">
          {atual ? (
            <Edicao
              key={atual.id}
              perfil={atual}
              ehVoce={atual.id === eu?.id}
              naMesa={!!mesa.data?.has(atual.id)}
              onSalvo={() => void queryClient.invalidateQueries({ queryKey: ['usuarios'] })}
            />
          ) : (
            <p className="text-suave">Escolha um usuário para editar.</p>
          )}
        </aside>
      </div>
    </Pagina>
  )
}
