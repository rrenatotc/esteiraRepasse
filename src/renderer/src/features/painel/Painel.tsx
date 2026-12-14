// RF17: painel do gestor. Números do período pela data da venda (igual à
// aba Planilha), vendido por loja da proposta,
// o que está em andamento agora e os últimos 12 meses. RF18: exportação.
// Gráficos de uma série só: uma cor (azul VW), sem legenda, valores em
// texto ao lado ou no tooltip, e uma visão em tabela.
import { useQuery } from '@tanstack/react-query'
import { endOfMonth, endOfYear, format, startOfMonth, startOfYear, subDays, subMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { AlertTriangle } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { centavosDeDecimal, formatarCentavos } from '@shared/moeda'
import type { StatusDemanda } from '@shared/tipos'
import { BotoesExportar } from '@renderer/components/Exportar'
import { Girando } from '@renderer/components/ui/button'
import { Pagina } from '@renderer/components/Pagina'
import { COR_TRILHO, ROTULO_STATUS } from '@renderer/components/Status'
import { COLUNAS_DEMANDAS } from '@renderer/features/fila/colunas'
import { listarPeriodo } from '@renderer/features/fila/api'
import { mensagemErro } from '@renderer/lib/erros'
import { supabase } from '@renderer/lib/supabase'
import { cn } from '@renderer/lib/utils'

type Numero = number | string
interface Indicadores {
  registradas: number
  canceladas: number
  faturadas: number
  com_nf: number
  valor_faturado: Numero
  ticket_medio: Numero | null
  horas_ate_faturar: Numero | null
  horas_uteis_ate_faturar: Numero | null
  pendencias_abertas: number
  abertas_por_status: Record<'nova' | 'em_proposta' | 'proposta_emitida' | 'faturada' | 'pendente', number>
  por_loja: { codigo: string; nome: string; registradas: number; faturadas: number; valor_faturado: Numero }[]
  por_mes: { mes: string; faturadas: number; valor_faturado: Numero }[]
}

type ChavePeriodo = 'mes' | 'mes-passado' | '90' | 'ano'
const PERIODOS: { chave: ChavePeriodo; rotulo: string; datas: (hoje: Date) => [Date, Date] }[] = [
  { chave: 'mes', rotulo: 'Este mês', datas: (h) => [startOfMonth(h), h] },
  { chave: 'mes-passado', rotulo: 'Mês passado', datas: (h) => [startOfMonth(subMonths(h, 1)), endOfMonth(subMonths(h, 1))] },
  { chave: '90', rotulo: 'Últimos 90 dias', datas: (h) => [subDays(h, 89), h] },
  { chave: 'ano', rotulo: 'Este ano', datas: (h) => [startOfYear(h), endOfYear(h) > h ? h : endOfYear(h)] }
]

const centavos = (v: Numero | null): number => (v === null ? 0 : centavosDeDecimal(v))
const reais = (v: Numero | null): string => formatarCentavos(centavos(v))
const iso = (d: Date): string => format(d, 'yyyy-MM-dd')
const nomeMes = (mes: string, longo = false): string =>
  format(new Date(`${mes}-01T12:00:00`), longo ? 'MMMM yyyy' : 'MMM', { locale: ptBR }).replace('.', '')

async function buscarIndicadores(inicio: Date, fim: Date): Promise<Indicadores> {
  const { data, error } = await supabase.rpc('indicadores_painel', { p_inicio: iso(inicio), p_fim: iso(fim) })
  if (error) throw error
  return data as unknown as Indicadores
}

function Numeral({
  rotulo,
  valor,
  detalhe,
  alerta,
  destaque
}: {
  rotulo: string
  valor: ReactNode
  detalhe?: ReactNode
  alerta?: boolean
  /** O número principal do painel: cartão azul VW. */
  destaque?: boolean
}): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1.5 rounded-2xl border p-5',
        destaque ? 'border-vw bg-vw text-white shadow-[0_12px_32px_-18px_rgba(0,30,80,0.6)]' : 'border-linha bg-superficie',
        alerta && 'border-alerta-parado/30 bg-[#fdf3ee]'
      )}
    >
      <span className={cn('text-[12px] font-semibold tracking-wider uppercase', destaque ? 'text-white/70' : 'text-suave')}>{rotulo}</span>
      <span
        className={cn(
          'numeros flex items-center gap-1.5 truncate text-[28px] leading-9 font-semibold tracking-tight',
          destaque ? 'text-white' : 'text-vw',
          alerta && 'text-alerta-parado'
        )}
      >
        {alerta && <AlertTriangle className="size-5 shrink-0" aria-hidden />}
        {valor}
      </span>
      {detalhe && <span className={cn('text-[12px]', destaque ? 'text-white/70' : 'text-suave')}>{detalhe}</span>}
    </div>
  )
}

function Secao({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }): React.JSX.Element {
  return (
    <section className="cartao p-6">
      <header className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-vw">{titulo}</h2>
        {acao}
      </header>
      {children}
    </section>
  )
}

/** Tabela com barra embutida: cada linha é uma loja, a barra é o vendido. */
function PorLoja({ lojas }: { lojas: Indicadores['por_loja'] }): React.JSX.Element {
  const max = Math.max(1, ...lojas.map((l) => centavos(l.valor_faturado)))
  const ordenadas = [...lojas].sort((a, b) => centavos(b.valor_faturado) - centavos(a.valor_faturado) || a.codigo.localeCompare(b.codigo))
  return (
    <table className="w-full text-[13px]">
      <thead>
        <tr className="text-left text-[11px] tracking-wider text-suave uppercase">
          <th className="pb-3 font-semibold">Loja da proposta</th>
          <th className="pb-3 font-semibold" aria-label="Vendido (barra)" />
          <th className="pb-3 text-right font-semibold">Vendido</th>
          <th className="pb-3 text-right font-semibold">Vendas</th>
          <th className="pb-3 text-right font-semibold">Registradas</th>
        </tr>
      </thead>
      <tbody className="numeros">
        {ordenadas.map((l) => {
          const largura = (centavos(l.valor_faturado) / max) * 100
          return (
            <tr key={l.codigo} className="h-9">
              <td className="pr-3 whitespace-nowrap">
                <span className="text-suave">{l.codigo}</span> <span className="font-medium text-vw">{l.nome}</span>
              </td>
              <td className="w-[40%] pr-3">
                {largura > 0 && (
                  <div className="h-2.5 rounded-full bg-vw-acao" style={{ width: `${Math.max(largura, 1)}%` }} title={`${l.codigo} ${l.nome}: ${reais(l.valor_faturado)}`} />
                )}
              </td>
              <td className="pr-3 text-right font-semibold whitespace-nowrap text-vw">{centavos(l.valor_faturado) > 0 ? reais(l.valor_faturado) : <span className="text-grafite">—</span>}</td>
              <td className="pr-3 text-right">{l.faturadas || <span className="text-grafite">—</span>}</td>
              <td className="text-right text-grafite">{l.registradas || '—'}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function EmAndamento({ abertas }: { abertas: Indicadores['abertas_por_status'] }): React.JSX.Element {
  const ordem: StatusDemanda[] = ['nova', 'em_proposta', 'proposta_emitida', 'faturada', 'pendente']
  const max = Math.max(1, ...ordem.map((s) => abertas[s as keyof typeof abertas]))
  return (
    <ul className="flex flex-col gap-3.5 text-[13px]">
      {ordem.map((s) => {
        const n = abertas[s as keyof typeof abertas]
        return (
          <li key={s} className="grid grid-cols-[120px_1fr_32px] items-center gap-3">
            <span className="text-tinta">{ROTULO_STATUS[s]}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-nevoa">
              {n > 0 && <span className={cn('block h-2.5 rounded-full', COR_TRILHO[s])} style={{ width: `${(n / max) * 100}%` }} />}
            </span>
            <span className="numeros text-right font-semibold text-vw">{n}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** Barras verticais dos 12 meses, com tooltip por barra e rótulo só no mês atual e no maior. */
function PorMes({ meses }: { meses: Indicadores['por_mes'] }): React.JSX.Element {
  const [foco, setFoco] = useState<number | null>(null)
  const valores = meses.map((m) => centavos(m.valor_faturado))
  const max = Math.max(1, ...valores)
  const iMax = valores.indexOf(Math.max(...valores))
  const ALTURA = 160
  return (
    <div className="relative">
      <div className="flex h-[200px] items-end gap-2 border-b border-linha pt-6" onMouseLeave={() => setFoco(null)}>
        {meses.map((m, i) => {
          const h = (valores[i] / max) * ALTURA
          const rotulado = (i === meses.length - 1 || i === iMax) && valores[i] > 0
          return (
            <div
              key={m.mes}
              className="relative flex h-full flex-1 flex-col items-center justify-end"
              onMouseEnter={() => setFoco(i)}
              tabIndex={0}
              onFocus={() => setFoco(i)}
              onBlur={() => setFoco(null)}
              aria-label={`${nomeMes(m.mes, true)}: ${reais(m.valor_faturado)}, ${m.faturadas} vendas`}
            >
              {rotulado && foco === null && (
                <span className="numeros absolute text-[11px] font-semibold whitespace-nowrap text-vw" style={{ bottom: h + 4 }}>
                  {formatarCentavos(valores[i]).replace(/,\d{2}$/, '')}
                </span>
              )}
              <div
                className={cn('w-full max-w-9 rounded-t-lg bg-vw-acao transition-opacity', foco !== null && foco !== i && 'opacity-40')}
                style={{ height: valores[i] > 0 ? Math.max(h, 2) : 0 }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-2 text-[11px] text-suave capitalize">
        {meses.map((m) => (
          <span key={m.mes} className="flex-1 text-center">
            {nomeMes(m.mes)}
          </span>
        ))}
      </div>
      {foco !== null && (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-0 z-10 rounded-xl bg-vw px-3.5 py-2.5 text-[13px] text-white shadow-[0_12px_32px_-12px_rgba(0,30,80,0.5)]"
          style={{ left: `clamp(0px, calc(${((foco + 0.5) / meses.length) * 100}% - 80px), calc(100% - 160px))`, width: 160 }}
        >
          <p className="font-semibold capitalize">{nomeMes(meses[foco].mes, true)}</p>
          <p className="numeros text-[15px] font-semibold">{reais(meses[foco].valor_faturado)}</p>
          <p className="numeros text-white/70">{meses[foco].faturadas} vendas</p>
        </div>
      )}
    </div>
  )
}

function TabelaMeses({ meses }: { meses: Indicadores['por_mes'] }): React.JSX.Element {
  return (
    <table className="w-full text-[13px]">
      <thead>
        <tr className="text-left text-[11px] tracking-wider text-suave uppercase">
          <th className="pb-3 font-semibold">Mês</th>
          <th className="pb-3 text-right font-semibold">Vendido</th>
          <th className="pb-3 text-right font-semibold">Vendas</th>
        </tr>
      </thead>
      <tbody className="numeros">
        {meses.map((m) => (
          <tr key={m.mes} className="h-9 border-t border-linha">
            <td className="text-vw capitalize">{nomeMes(m.mes, true)}</td>
            <td className="text-right font-semibold text-vw">{reais(m.valor_faturado)}</td>
            <td className="text-right">{m.faturadas}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Painel(): React.JSX.Element {
  const [chave, setChave] = useState<ChavePeriodo>('mes')
  const [tabela, setTabela] = useState(false)
  const [inicio, fim] = PERIODOS.find((p) => p.chave === chave)!.datas(new Date())
  const indicadores = useQuery({ queryKey: ['painel', iso(inicio), iso(fim)], queryFn: () => buscarIndicadores(inicio, fim) })
  const demandas = useQuery({ queryKey: ['painel', 'demandas', iso(inicio), iso(fim)], queryFn: () => listarPeriodo(inicio, fim) })
  const r = indicadores.data

  return (
    <Pagina
      titulo="Painel"
      descricao="Como estão as vendas do repasse no período escolhido."
      acoes={<BotoesExportar base={`vendas_${iso(inicio)}_a_${iso(fim)}`} colunas={COLUNAS_DEMANDAS} linhas={demandas.data ?? []} />}
    >
      <div className="mb-6 flex items-center gap-4">
        <div role="tablist" aria-label="Período" className="flex gap-1 rounded-full border border-linha bg-superficie p-1">
          {PERIODOS.map((p) => (
            <button
              key={p.chave}
              role="tab"
              aria-selected={chave === p.chave}
              onClick={() => setChave(p.chave)}
              className={cn(
                'h-8 rounded-full px-4 text-[13px] font-semibold text-suave transition-colors hover:text-vw',
                chave === p.chave && 'bg-vw text-white hover:text-white'
              )}
            >
              {p.rotulo}
            </button>
          ))}
        </div>
        <span className="numeros text-[13px] text-suave">
          {format(inicio, 'dd/MM/yyyy')} a {format(fim, 'dd/MM/yyyy')}
        </span>
      </div>

      {indicadores.isPending && (
        <p className="flex items-center gap-2 text-suave">
          <Girando /> Calculando os números…
        </p>
      )}
      {indicadores.isError && <p className="rounded-xl border border-erro/20 bg-erro-fundo px-4 py-3 text-erro">{mensagemErro(indicadores.error)}</p>}
      {r && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-3 gap-4 min-[1700px]:grid-cols-6">
            <Numeral destaque rotulo="Vendido" valor={reais(r.valor_faturado)} detalhe="pela data da venda, igual à Planilha" />
            <Numeral rotulo="Vendas" valor={r.faturadas} detalhe={`${r.com_nf} com NF emitida`} />
            <Numeral rotulo="Ticket médio" valor={r.ticket_medio === null ? '—' : reais(r.ticket_medio)} />
            <Numeral
              rotulo="Tempo até faturar"
              valor={r.horas_uteis_ate_faturar === null ? '—' : `${Number(r.horas_uteis_ate_faturar).toLocaleString('pt-BR')} h`}
              detalhe={r.horas_ate_faturar === null ? 'úteis, da venda à NF' : `úteis (${Number(r.horas_ate_faturar).toLocaleString('pt-BR')} h corridas)`}
            />
            <Numeral rotulo="Vendas registradas" valor={r.registradas} detalhe={r.canceladas ? `${r.canceladas} canceladas` : undefined} />
            <Numeral rotulo="Pendências abertas" valor={r.pendencias_abertas} alerta={r.pendencias_abertas > 0} detalhe="com o vendedor agora" />
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Secao titulo="Vendido por loja da proposta">
              <PorLoja lojas={r.por_loja} />
            </Secao>
            <Secao titulo="Em andamento agora">
              <EmAndamento abertas={r.abertas_por_status} />
            </Secao>
          </div>

          <Secao
            titulo="Vendido nos últimos 12 meses"
            acao={
              <button onClick={() => setTabela((t) => !t)} className="text-[13px] font-semibold text-vw-acao hover:underline">
                {tabela ? 'Ver gráfico' : 'Ver como tabela'}
              </button>
            }
          >
            {tabela ? <TabelaMeses meses={r.por_mes} /> : <PorMes meses={r.por_mes} />}
          </Secao>
        </div>
      )}
    </Pagina>
  )
}
