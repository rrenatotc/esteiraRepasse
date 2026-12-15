// Aba "Antes da NF": vendas com proposta e ainda sem nota. A documentação já
// faz o acordo ou o requerimento e marca aqui; quando a venda faturar, o
// processo começa direto em "Aguardando".
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { Check, FileSignature, Undo2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { DocumentoVeiculo } from '@shared/documentos'
import { placaParaMercosul } from '@shared/placa'
import { ROTULO_STATUS } from '@renderer/components/Status'
import { Button } from '@renderer/components/ui/button'
import { Mensagem } from '@renderer/features/vendas/componentes'
import { mensagemErro } from '@renderer/lib/erros'
import { cn } from '@renderer/lib/utils'
import { listarAntesDaNf, registrarPreDocumento, type Processo } from './api'
import { CHAVES_DOCUMENTOS } from './useDocumentosRepasse'

const FEITO: Record<DocumentoVeiculo, string> = { dut_verde: 'Acordo feito', digital: 'Requerimento feito' }

export function useAntesDaNf(): ReturnType<typeof useQuery<Processo[]>> {
  return useQuery({ queryKey: CHAVES_DOCUMENTOS.antesDaNf, queryFn: listarAntesDaNf, refetchInterval: 60_000 })
}

function nome(p: Processo): string {
  return p.lojista?.nome_fantasia?.trim() || p.lojista?.razao_social || '—'
}

function veiculo(p: Processo): string {
  const snap = (p.veiculo_snapshot ?? {}) as { marca?: string; modelo?: string }
  return [snap.marca ?? p.veiculo?.marca, snap.modelo ?? p.veiculo?.modelo].filter(Boolean).join(' ')
}

/** Filtro igual ao da lista principal: placa (antiga ou Mercosul), lojista ou veículo. */
export function filtrarAntesDaNf(lista: Processo[], termo: string, loja: string): Processo[] {
  const t = termo.trim().toLowerCase()
  const soLetras = (x: string): string => x.toLowerCase().replace(/[^a-z0-9]/g, '')
  const tPlaca = soLetras(t)
  const tMercosul = placaParaMercosul(t)
  return lista.filter(
    (p) =>
      (!loja || p.loja?.codigo === loja) &&
      (!t ||
        (!!tPlaca && soLetras(p.placa).includes(tPlaca)) ||
        (!!tMercosul && placaParaMercosul(p.placa) === tMercosul) ||
        nome(p).toLowerCase().includes(t) ||
        veiculo(p).toLowerCase().includes(t))
  )
}

export function AntesDaNf({
  lista,
  carregando,
  podeEditar,
  onAcordo
}: {
  lista: Processo[]
  carregando: boolean
  podeEditar: boolean
  onAcordo: (p: Processo) => void
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const navegar = useNavigate()
  const marcar = useMutation({
    mutationFn: ({ id, tipo }: { id: string; tipo: DocumentoVeiculo | null }) => registrarPreDocumento(id, tipo),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['documentos'] })
  })

  // Os ainda não feitos primeiro.
  const ordenada = [...lista].sort((a, b) => Number(!!a.pre_documento) - Number(!!b.pre_documento))

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-suave">
        Vendas com proposta e ainda sem nota fiscal. Faça o acordo ou o requerimento e marque aqui: quando a venda
        faturar, o carro entra direto em <b className="font-semibold text-vw">Aguardando</b>.
      </p>
      {marcar.isError && <Mensagem tom="erro">{mensagemErro(marcar.error)}</Mensagem>}
      {ordenada.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-linha bg-white px-4 py-16 text-center text-[14px] text-suave">
          {carregando ? 'Carregando…' : 'Nenhuma venda com proposta esperando nota.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ordenada.map((p) => {
            const ocupado = marcar.isPending && marcar.variables?.id === p.id
            return (
              <li key={p.id} className={cn('cartao px-4 py-3', p.pre_documento && 'bg-[#f3faf5]')}>
                <div className="grid grid-cols-[96px_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_440px] items-center gap-3">
                  <button
                    className="tipo-placa justify-self-start rounded-md border border-vw/25 bg-white px-2 py-0.5 text-left text-[14px] text-vw transition-colors hover:border-vw-acao hover:text-vw-acao"
                    onClick={() => navegar(`/app/fila/${p.id}`)}
                    title="Abrir a demanda"
                  >
                    {p.placa}
                  </button>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-vw">{nome(p)}</span>
                    <span className="block truncate text-[12px] text-suave">
                      {veiculo(p)} · {p.loja?.codigo}
                    </span>
                  </span>
                  <span className="min-w-0 truncate text-[13px] text-vw">
                    {ROTULO_STATUS[p.status]}
                    {p.numero_proposta && <span className="numeros text-suave"> · nº {p.numero_proposta}</span>}
                  </span>
                  <span className="min-w-0 truncate text-[13px]">
                    {p.pre_documento ? (
                      <span className="font-semibold text-ok">
                        ✓ {FEITO[p.pre_documento]}
                        {p.pre_documento_em && (
                          <span className="numeros font-normal text-suave">
                            {' '}
                            em {format(parseISO(p.pre_documento_em), 'dd/MM')}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-suave">Documento não feito</span>
                    )}
                  </span>
                  <span className="flex items-center justify-end gap-1">
                    {podeEditar &&
                      (p.pre_documento ? (
                        <Button
                          variante="fantasma"
                          tamanho="sm"
                          disabled={ocupado}
                          onClick={() => marcar.mutate({ id: p.id, tipo: null })}
                          title="Desfazer a marcação"
                        >
                          <Undo2 className="size-3.5" aria-hidden /> Desfazer
                        </Button>
                      ) : (
                        <>
                          <Button
                            variante="fantasma"
                            tamanho="sm"
                            onClick={() => onAcordo(p)}
                            title="Gerar o acordo (DUT físico)"
                          >
                            <FileSignature className="size-3.5" aria-hidden /> Gerar acordo
                          </Button>
                          <Button
                            variante="secundario"
                            tamanho="sm"
                            disabled={ocupado}
                            onClick={() => marcar.mutate({ id: p.id, tipo: 'dut_verde' })}
                          >
                            <Check className="size-3.5" aria-hidden /> Acordo feito
                          </Button>
                          <Button
                            variante="secundario"
                            tamanho="sm"
                            disabled={ocupado}
                            onClick={() => marcar.mutate({ id: p.id, tipo: 'digital' })}
                          >
                            <Check className="size-3.5" aria-hidden /> Requerimento feito
                          </Button>
                        </>
                      ))}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
