import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { PapelUsuario } from '@shared/tipos'
import { Emblema } from '@renderer/components/Emblema'
import { Button, Girando } from '@renderer/components/ui/button'
import { FormTrocarSenha } from '@renderer/features/auth/TrocarSenha'
import { useAuth } from './auth'
import { INICIO } from './navegacao'

export function Carregando(): React.JSX.Element {
  return (
    <div className="flex h-full items-center justify-center gap-2 text-suave" role="status">
      <Girando /> Carregando…
    </div>
  )
}

/** Exige login e perfil ativo; opcionalmente restringe por papel. */
export function Protegida({ papeis, children }: { papeis?: PapelUsuario[]; children: ReactNode }): React.JSX.Element {
  const { carregando, sessao, perfil, sair } = useAuth()
  const local = useLocation()

  if (carregando) return <Carregando />
  if (!sessao) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />
  if (sessao.user.user_metadata?.trocar_senha) {
    return (
      <TelaCentral titulo="Crie uma senha nova" texto="Você entrou com uma senha provisória. Escolha uma senha só sua para continuar.">
        <FormTrocarSenha />
        <button onClick={() => void sair()} className="mt-6 text-[13px] text-suave hover:text-vw">
          Sair
        </button>
      </TelaCentral>
    )
  }
  if (!perfil || !perfil.ativo) {
    return (
      <TelaCentral
        titulo="Aguardando liberação"
        texto="Sua conta foi criada. O repasse precisa liberar seu acesso; assim que liberar, é só abrir o app de novo."
      >
        <div className="flex gap-2">
          <Button onClick={() => window.location.reload()}>Já liberaram</Button>
          <Button variante="secundario" onClick={() => void sair()}>
            Sair
          </Button>
        </div>
      </TelaCentral>
    )
  }
  if (papeis && !papeis.includes(perfil.papel)) return <Navigate to={INICIO[perfil.papel]} replace />
  return <>{children}</>
}

export function IrParaInicio(): React.JSX.Element {
  const { carregando, perfil } = useAuth()
  if (carregando) return <Carregando />
  return <Navigate to={perfil ? INICIO[perfil.papel] : '/entrar'} replace />
}

function TelaCentral({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }): React.JSX.Element {
  return (
    <div className="flex h-full items-center justify-center bg-white px-6">
      <div className="w-full max-w-[420px] animate-surgir">
        <Emblema tamanho={44} />
        <h1 className="mt-6 text-[26px] font-semibold text-vw">{titulo}</h1>
        <p className="mt-2 mb-7 text-suave">{texto}</p>
        {children}
      </div>
    </div>
  )
}
