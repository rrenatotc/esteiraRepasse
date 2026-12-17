// Mesa de avaliação: Pendentes / Concluídas / Com erro. Só para aprovadores.
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Carregando } from '@renderer/app/Protegida'
import { Pagina } from '@renderer/components/Pagina'
import { Girando } from '@renderer/components/ui/button'
import { CartaoAprovacao } from './CartaoAprovacao'
import { CartaoConcluida } from './CartaoConcluida'
import { Aviso, ChipBravos, ChipPonte, Segmentos, Vazio } from './componentes'
import { useEhAprovador, useLinkagens } from './useLinkagem'

type Filtro = 'pendentes' | 'concluidas' | 'erro'

const NA_FILA = ['consultando', 'aprovada', 'gravando']

/** Rota /app/mesa: quem não é da mesa volta para o início. */
export function MesaAvaliacaoProtegida(): React.JSX.Element {
  const { ehAprovador, carregando } = useEhAprovador()
  if (carregando) return <Carregando />
  if (!ehAprovador) return <Navigate to="/app" replace />
  return <MesaAvaliacao />
}

function MesaAvaliacao(): React.JSX.Element {
  const dados = useLinkagens('todas')
  const [filtro, setFiltro] = useState<Filtro>('pendentes')
  const itens = dados.itens
  const pendentes = itens
    .filter((l) => l.status === 'aguardando_aprovacao')
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  const naFila = itens.filter((l) => NA_FILA.includes(l.status))
  const concluidas = itens.filter((l) => l.status === 'linkada' || l.status === 'recusada')
  const comErro = itens.filter((l) => l.status === 'erro')

  return (
    <Pagina
      titulo="Mesa de avaliação"
      descricao="Confira o valor, ajuste se precisar e aprove. A gravação no Bravos é automática."
      acoes={
        <div className="flex items-center gap-2">
          <ChipBravos status={dados.bravos} />
          <ChipPonte ok={dados.ponteOk} />
        </div>
      }
    >
      <div className="mb-6">
        <Segmentos<Filtro>
          opcoes={[
            { id: 'pendentes', rotulo: 'Pendentes', n: pendentes.length },
            { id: 'concluidas', rotulo: 'Concluídas', n: concluidas.length },
            { id: 'erro', rotulo: 'Com erro', n: comErro.length }
          ]}
          ativo={filtro}
          aoTrocar={setFiltro}
        />
      </div>
      {dados.erro && (
        <div className="mb-6">
          <Aviso tom="erro">{dados.erro}</Aviso>
        </div>
      )}

      {dados.carregando ? (
        <div className="mt-12 flex justify-center text-suave" role="status">
          <Girando className="h-6 w-6" />
        </div>
      ) : (
        <div className="space-y-4">
          {filtro === 'pendentes' && (
            <>
              {pendentes.length === 0 && <Vazio texto="Nada para aprovar agora." />}
              {pendentes.map((l) => (
                <CartaoAprovacao key={l.id} linkagem={l} />
              ))}
              {naFila.length > 0 && (
                <p className="flex items-center gap-2 pt-2 text-sm text-suave">
                  <Girando className="h-3.5 w-3.5" />
                  {naFila.length}{' '}
                  {naFila.length === 1 ? 'pedido sendo processado' : 'pedidos sendo processados'} no
                  Bravos (consulta neste PC, gravação pela ponte).
                </p>
              )}
            </>
          )}
          {filtro === 'concluidas' &&
            (concluidas.length === 0 ? (
              <Vazio texto="Nenhuma linkagem concluída ainda." />
            ) : (
              concluidas.map((l) => <CartaoConcluida key={l.id} linkagem={l} />)
            ))}
          {filtro === 'erro' &&
            (comErro.length === 0 ? (
              <Vazio texto="Nenhum pedido com erro." />
            ) : (
              comErro.map((l) => <CartaoAprovacao key={l.id} linkagem={l} />)
            ))}
        </div>
      )}
    </Pagina>
  )
}
