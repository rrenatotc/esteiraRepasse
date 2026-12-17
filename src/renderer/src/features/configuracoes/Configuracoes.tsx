import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import type { Config } from '@shared/ipc'
import { useEstadoAtualizacao } from '@renderer/app/Atualizacao'
import { useAuth } from '@renderer/app/auth'
import { FormTrocarSenha } from '@renderer/features/auth/TrocarSenha'
import { Pagina } from '@renderer/components/Pagina'
import { Button } from '@renderer/components/ui/button'
import {
  ContatosProcesso,
  EmpresasAcordo,
  ModelosDocumento,
  PastasDocumentos
} from '@renderer/features/documentos/AjustesDocumentos'
import { CHAVES } from '@renderer/features/estoque/useEstoqueRepasse'

const ROTULO_PAPEL = {
  vendedor: 'Vendedor',
  repasse: 'Repasse',
  documentos: 'Documentos',
  gestor: 'Gestor'
} as const

function Secao({
  titulo,
  descricao,
  children
}: {
  titulo: string
  descricao?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className="cartao mb-5 p-6">
      <h2 className="text-[16px] font-semibold text-vw">{titulo}</h2>
      {descricao && <p className="mt-0.5 text-[13px] text-suave">{descricao}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Alternar({
  rotulo,
  descricao,
  marcado,
  onChange
}: {
  rotulo: string
  descricao: string
  marcado: boolean
  onChange: (v: boolean) => void
}): React.JSX.Element {
  return (
    <label className="flex items-start gap-3 rounded-xl px-1 py-2.5 transition-colors hover:bg-nevoa">
      <input
        type="checkbox"
        checked={marcado}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 accent-vw-acao"
      />
      <span>
        <span className="block font-medium">{rotulo}</span>
        <span className="block text-[13px] text-suave">{descricao}</span>
      </span>
    </label>
  )
}

function PastaBravos({ pasta }: { pasta: string | null }): React.JSX.Element {
  const queryClient = useQueryClient()
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null)
  const escolher = useMutation({
    mutationFn: () => window.esteira.estoque.escolherPasta(),
    onSuccess: async (r) => {
      if (!r) return
      if ('erro' in r) return setMensagem({ tom: 'erro', texto: r.erro })
      setMensagem({ tom: 'ok', texto: `Pasta salva. ${r.planilhas} planilhas encontradas.` })
      await queryClient.invalidateQueries({ queryKey: ['config'] })
      queryClient.setQueryData(CHAVES.status, await window.esteira.estoque.observar(true))
    }
  })
  return (
    <div className="mb-3 flex flex-col gap-2">
      <span className="text-[13px] font-semibold">Pasta de relatórios do Bravos</span>
      <div className="flex items-center gap-3">
        <code className="min-w-0 flex-1 truncate rounded-xl border border-linha bg-nevoa px-3.5 py-2.5 text-[13px]">
          {pasta ?? 'Nenhuma pasta escolhida'}
        </code>
        <Button
          variante="secundario"
          onClick={() => escolher.mutate()}
          disabled={escolher.isPending}
        >
          Escolher pasta
        </Button>
      </div>
      {mensagem && (
        <p
          role="status"
          className={mensagem.tom === 'erro' ? 'text-[13px] text-erro' : 'text-[13px] text-ok'}
        >
          {mensagem.texto}
        </p>
      )}
    </div>
  )
}

/** Senha do Oracle do Bravos neste PC (só leitura das avaliações na Linkagem). */
function SenhaBravos(): React.JSX.Element {
  const queryClient = useQueryClient()
  const [senha, setSenha] = useState('')
  const status = useQuery({
    queryKey: ['linkagem', 'bravos'],
    queryFn: () => window.esteira.bravos.status()
  })
  const salvar = useMutation({
    mutationFn: () => window.esteira.bravos.salvarSenha(senha),
    onSuccess: (s) => {
      setSenha('')
      queryClient.setQueryData(['linkagem', 'bravos'], s)
    }
  })
  const testar = useMutation({
    mutationFn: () => window.esteira.bravos.testar(),
    onSuccess: (s) => queryClient.setQueryData(['linkagem', 'bravos'], s)
  })
  const s = status.data
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px]">
        {!s
          ? 'Verificando…'
          : !s.configurado
            ? 'Sem senha neste computador: a Linkagem não consegue consultar o Bravos.'
            : s.erro
              ? s.erro
              : 'Conectado. A Linkagem consulta as avaliações direto no Bravos.'}
      </p>
      <form
        className="flex items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (senha) salvar.mutate()
        }}
      >
        <input
          type="password"
          autoComplete="off"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          placeholder={
            s?.configurado ? 'Trocar a senha do usuário REPASSE' : 'Senha do usuário REPASSE'
          }
          className="min-w-0 flex-1 rounded-xl border border-linha bg-white px-3.5 py-2.5 text-[13px]"
        />
        <Button type="submit" disabled={!senha || salvar.isPending}>
          Salvar e testar
        </Button>
        {s?.configurado && (
          <Button
            type="button"
            variante="secundario"
            onClick={() => testar.mutate()}
            disabled={testar.isPending}
          >
            Testar
          </Button>
        )}
      </form>
    </div>
  )
}

function SobreVersao({ versao }: { versao: string | undefined }): React.JSX.Element {
  const estado = useEstadoAtualizacao()
  const procurar = useMutation({ mutationFn: () => window.esteira.atualizacao.procurar() })
  const texto = !estado
    ? ''
    : estado.tipo === 'desenvolvimento'
      ? 'Versão de desenvolvimento: atualização automática desligada.'
      : estado.tipo === 'procurando'
        ? 'Procurando atualização…'
        : estado.tipo === 'atualizado'
          ? 'Você está na versão mais recente.'
          : estado.tipo === 'baixando'
            ? `Baixando a versão ${estado.versao} (${estado.progresso}%)…`
            : estado.tipo === 'pronta'
              ? `Versão ${estado.versao} pronta. Use "Reiniciar para atualizar" no topo da tela.`
              : estado.mensagem
  return (
    <div className="flex flex-col gap-3">
      <p>
        <span className="numeros">Versão {versao ?? '—'}</span>
        <span className="block text-[13px] text-suave">{texto}</span>
      </p>
      <div>
        <Button
          variante="secundario"
          onClick={() => procurar.mutate()}
          disabled={
            procurar.isPending || estado?.tipo === 'desenvolvimento' || estado?.tipo === 'baixando'
          }
        >
          Procurar atualização
        </Button>
      </div>
    </div>
  )
}

export function Configuracoes(): React.JSX.Element {
  const { perfil, sessao, sair } = useAuth()
  const queryClient = useQueryClient()
  const config = useQuery({ queryKey: ['config'], queryFn: () => window.esteira.config.ler() })
  const info = useQuery({ queryKey: ['app-info'], queryFn: () => window.esteira.app.info() })
  const salvar = useMutation({
    mutationFn: (parcial: Partial<Config>) => window.esteira.config.salvar(parcial),
    onSuccess: (nova) => queryClient.setQueryData(['config'], nova)
  })

  return (
    <Pagina
      titulo="Ajustes"
      descricao="Sua conta, este computador e o funcionamento da esteira."
      estreita
    >
      <Secao titulo="Conta">
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="grid size-12 shrink-0 place-items-center rounded-full bg-vw text-[15px] font-semibold text-white"
          >
            {(perfil?.nome ?? '?')
              .trim()
              .split(/\s+/)
              .filter((_, i, a) => i === 0 || i === a.length - 1)
              .map((p) => p[0])
              .join('')
              .toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold text-vw">{perfil?.nome}</p>
            <p className="truncate text-[13px] text-suave">{sessao?.user.email}</p>
          </div>
          <Button variante="secundario" onClick={() => void sair()}>
            Sair da conta
          </Button>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-nevoa px-4 py-3">
            <dt className="text-[11px] font-semibold tracking-wide text-suave uppercase">Papel</dt>
            <dd className="mt-0.5 font-medium">{perfil ? ROTULO_PAPEL[perfil.papel] : '—'}</dd>
          </div>
          <div className="rounded-xl bg-nevoa px-4 py-3">
            <dt className="text-[11px] font-semibold tracking-wide text-suave uppercase">Loja</dt>
            <dd className="mt-0.5 font-medium">
              {perfil?.loja ? `${perfil.loja.codigo} ${perfil.loja.nome}` : '—'}
            </dd>
          </div>
        </dl>
      </Secao>

      <Secao
        titulo="Sua senha"
        descricao="Use pelo menos 8 caracteres. Vale para o próximo login neste e em outros computadores."
      >
        <div className="max-w-md">
          <FormTrocarSenha />
        </div>
      </Secao>

      {config.data && (
        <Secao titulo="Este computador">
          <Alternar
            rotulo="Iniciar com o Windows"
            descricao="Abre minimizado na bandeja para as notificações chegarem desde o início do dia."
            marcado={config.data.iniciarComWindows}
            onChange={(v) => salvar.mutate({ iniciarComWindows: v })}
          />
          <Alternar
            rotulo="Notificações do Windows"
            descricao="Avisa quando chega uma demanda nova ou quando uma venda sua muda de status."
            marcado={config.data.notificacoes}
            onChange={(v) => salvar.mutate({ notificacoes: v })}
          />
        </Secao>
      )}

      {perfil?.papel === 'repasse' && config.data && (
        <Secao titulo="Estoque do Bravos">
          <PastaBravos pasta={config.data.pastaBravos} />
          <Alternar
            rotulo="Aplicar automaticamente quando passar na trava"
            descricao="Nova exportação na pasta é aplicada sem clique e você só recebe o resultado. Arquivos com erro, mais antigos ou bloqueados continuam pedindo revisão."
            marcado={config.data.aplicarEstoqueAutomatico}
            onChange={(v) => salvar.mutate({ aplicarEstoqueAutomatico: v })}
          />
        </Secao>
      )}

      {perfil?.papel === 'repasse' && (
        <>
          <Secao titulo="Pastas dos documentos">
            <PastasDocumentos />
          </Secao>
          <Secao titulo="Empresas do acordo">
            <EmpresasAcordo />
          </Secao>
          <Secao titulo="Contatos do processo">
            <ContatosProcesso />
          </Secao>
          <Secao titulo="Modelos de documento">
            <ModelosDocumento />
          </Secao>
        </>
      )}

      <Secao
        titulo="Bravos"
        descricao="Usada pela Linkagem para ler as avaliações. Fica guardada cifrada só neste computador."
      >
        <SenhaBravos />
      </Secao>

      <Secao titulo="Sobre">
        <SobreVersao versao={info.data?.versao} />
      </Secao>
    </Pagina>
  )
}
