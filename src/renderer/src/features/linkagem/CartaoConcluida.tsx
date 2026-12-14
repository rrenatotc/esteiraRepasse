import { formatarReais, type Linkagem } from '@shared/linkagem'
import { Placa } from '@renderer/components/Placa'
import { StatusPill } from './componentes'
import { descricaoVeiculo } from './veiculo'

export function CartaoConcluida({ linkagem: l }: { linkagem: Linkagem }): React.JSX.Element {
  return (
    <article className="cartao grid grid-cols-[100px_1fr_auto_auto] items-center gap-6 px-6 py-4">
      <Placa placa={l.placa} />
      <div className="min-w-0">
        <p className="truncate font-semibold text-vw">
          {l.origem ? descricaoVeiculo(l) : `Cliente ${l.cliente}`}
        </p>
        <p className="text-sm text-suave">
          Cliente {l.cliente} · {l.loja.codigo} {l.loja.nome}
          {l.status === 'linkada' && ` · Avaliação nº ${l.avaliacao_bravos}`}
          {l.status === 'recusada' && l.motivo && ` · ${l.motivo}`}
          {l.solicitante_nome && ` · ${l.solicitante_nome}`}
        </p>
      </div>
      <span className="numeros font-semibold text-vw">
        {formatarReais(l.valor_aprovado ?? l.valor_avaliado)}
      </span>
      <StatusPill status={l.status} />
    </article>
  )
}
