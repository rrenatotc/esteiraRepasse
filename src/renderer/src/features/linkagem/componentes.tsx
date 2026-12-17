// Peças da Linkagem: aviso, valor em reais, status, carro e chip da ponte.
import {
  formatarNumeroReais,
  formatarReais,
  ROTULO_STATUS_LINKAGEM,
  valorDeDigitos,
  type Linkagem,
  type StatusBravos,
  type StatusLinkagem
} from '@shared/linkagem'
import { cn } from '@renderer/lib/utils'
import { descricaoVeiculo, detalhesVeiculo } from './veiculo'

type Tom = 'erro' | 'atencao' | 'info'

const TOM: Record<Tom, string> = {
  erro: 'border-erro/20 bg-erro-fundo text-erro',
  atencao: 'border-atencao/20 bg-atencao-fundo text-atencao',
  info: 'border-linha bg-nevoa text-suave'
}

export function Aviso({
  tom = 'info',
  children
}: {
  tom?: Tom
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      role={tom === 'erro' ? 'alert' : 'status'}
      className={cn('animate-surgir rounded-xl border px-4 py-3 text-sm', TOM[tom])}
    >
      {children}
    </div>
  )
}

/** Valor em reais com máscara de centavos (digita 9800000 → 98.000,00). */
export function CampoValor(p: {
  valor: number
  aoMudar: (v: number) => void
  rotulo: string
  desabilitado?: boolean
}): React.JSX.Element {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold tracking-wider text-suave uppercase">
        {p.rotulo}
      </span>
      <span className="flex h-12 items-center rounded-xl border border-linha bg-white px-4 transition-colors focus-within:border-vw-acao">
        <span className="mr-2 text-suave">R$</span>
        <input
          inputMode="numeric"
          value={formatarNumeroReais(p.valor)}
          disabled={p.desabilitado}
          onChange={(e) => p.aoMudar(valorDeDigitos(e.target.value))}
          onFocus={(e) => e.target.select()}
          className="numeros w-full bg-transparent text-right font-display text-xl font-semibold text-vw outline-none"
          aria-label={p.rotulo}
        />
      </span>
    </label>
  )
}

const COR: Record<StatusLinkagem, string> = {
  consultando: 'bg-nevoa text-suave',
  aguardando_aprovacao: 'bg-atencao-fundo text-atencao',
  aprovada: 'bg-superficie-selecionada text-vw-acao',
  gravando: 'bg-superficie-selecionada text-vw-acao',
  linkada: 'bg-ok-fundo text-ok',
  recusada: 'bg-nevoa text-suave',
  erro: 'bg-erro-fundo text-erro'
}

export function StatusPill({ status }: { status: StatusLinkagem }): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
        COR[status]
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {ROTULO_STATUS_LINKAGEM[status]}
    </span>
  )
}

export function Veiculo({ linkagem: l }: { linkagem: Linkagem }): React.JSX.Element | null {
  if (!l.origem) return null
  return (
    <div className="rounded-2xl bg-nevoa px-5 py-4">
      <p className="leading-snug font-semibold text-vw">{descricaoVeiculo(l)}</p>
      <p className="mt-1 text-sm text-suave">{detalhesVeiculo(l).join(' · ')}</p>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="text-xs font-semibold tracking-wider text-suave uppercase">
          Valor avaliado
        </span>
        <span className="numeros font-display text-xl font-semibold text-vw">
          {formatarReais(l.valor_avaliado)}
        </span>
      </div>
      {l.valor_aprovado != null && l.valor_aprovado !== l.valor_avaliado && (
        <div className="mt-1 flex items-baseline justify-between">
          <span className="text-xs font-semibold tracking-wider text-suave uppercase">
            Valor aprovado
          </span>
          <span className="numeros font-display text-xl font-semibold text-vw-acao">
            {formatarReais(l.valor_aprovado)}
          </span>
        </div>
      )}
    </div>
  )
}

/** Leitura do Bravos neste PC, para o cabeçalho das telas da linkagem. */
export function ChipBravos({ status }: { status: StatusBravos | null }): React.JSX.Element {
  const ok = !!status?.configurado && !status.erro
  const texto = !status
    ? 'Verificando o Bravos…'
    : !status.configurado
      ? 'Bravos sem senha neste PC — configure em Ajustes'
      : status.erro
        ? 'Bravos fora do ar — os pedidos ficam na fila'
        : 'Bravos conectado'
  return (
    <span
      className="inline-flex h-9 items-center gap-2 rounded-full border border-linha bg-white px-3.5 text-[13px] font-medium text-suave"
      title={status?.erro ?? texto}
    >
      <span className={cn('h-2 w-2 rounded-full', ok ? 'bg-ok' : 'bg-atencao')} aria-hidden />
      {texto}
    </span>
  )
}

/** Estado da ponte com o Bravos (gravação). */
export function ChipPonte({ ok }: { ok: boolean }): React.JSX.Element {
  return (
    <span
      className="inline-flex h-9 items-center gap-2 rounded-full border border-linha bg-white px-3.5 text-[13px] font-medium text-suave"
      title={
        ok
          ? 'A ponte que grava as linkagens aprovadas no Bravos está ativa.'
          : 'A ponte não respondeu no último minuto: as aprovadas esperam para gravar.'
      }
    >
      <span className={cn('h-2 w-2 rounded-full', ok ? 'bg-ok' : 'bg-atencao')} aria-hidden />
      {ok ? 'Gravação ligada' : 'Gravação parada — aprovadas esperam'}
    </span>
  )
}

export function Vazio({ texto }: { texto: string }): React.JSX.Element {
  return (
    <p className="rounded-2xl border border-dashed border-linha bg-white px-6 py-12 text-center text-suave">
      {texto}
    </p>
  )
}

/** Seleção segmentada (abas em pílula). */
export function Segmentos<T extends string>(p: {
  opcoes: Array<{ id: T; rotulo: string; n?: number }>
  ativo: T
  aoTrocar: (id: T) => void
}): React.JSX.Element {
  return (
    <div
      className="inline-flex rounded-full bg-white p-1 shadow-[inset_0_0_0_1px_var(--color-linha)]"
      role="tablist"
    >
      {p.opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={p.ativo === o.id}
          onClick={() => p.aoTrocar(o.id)}
          className={cn(
            'h-9 rounded-full px-4 text-sm font-semibold transition-colors',
            p.ativo === o.id ? 'bg-vw text-white' : 'text-suave hover:text-vw'
          )}
        >
          {o.rotulo}
          {o.n != null && (
            <span className={cn('ml-1.5', p.ativo === o.id ? 'text-white/70' : 'text-suave/70')}>
              {o.n}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}
