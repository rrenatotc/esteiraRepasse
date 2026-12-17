// Aba Linkagem: pedir uma linkagem (assistente) e acompanhar as suas.
import { useState } from 'react'
import type { Linkagem as TLinkagem } from '@shared/linkagem'
import { Pagina } from '@renderer/components/Pagina'
import { Aviso, ChipBravos, Segmentos } from './componentes'
import { MinhasLinkagens } from './MinhasLinkagens'
import { NovaLinkagem } from './NovaLinkagem'
import { useLinkagens } from './useLinkagem'

type Aba = 'nova' | 'minhas'

export function Linkagem(): React.JSX.Element {
  const dados = useLinkagens('minhas')
  const [aba, setAba] = useState<Aba>('nova')
  /** Pedido aberto na tela de status (depois de enviar ou ao clicar na lista). */
  const [aberto, setAberto] = useState<TLinkagem | null>(null)
  // A versão viva vem da lista; logo após enviar, usa a que a RPC devolveu.
  const abertoAtual = aberto ? (dados.itens.find((l) => l.id === aberto.id) ?? aberto) : null
  const comErro = dados.itens.filter((l) => l.status === 'erro').length

  return (
    <Pagina
      titulo="Linkagem"
      descricao="Leve a avaliação de um cliente para outra loja no Bravos."
      acoes={<ChipBravos status={dados.bravos} />}
    >
      <div className="mb-8 flex justify-center">
        <Segmentos<Aba>
          opcoes={[
            { id: 'nova', rotulo: 'Nova linkagem' },
            { id: 'minhas', rotulo: 'Minhas linkagens', n: comErro || undefined }
          ]}
          ativo={aba}
          aoTrocar={(id) => {
            setAba(id)
            setAberto(null)
          }}
        />
      </div>
      {dados.erro && (
        <div className="mx-auto mb-6 max-w-[640px]">
          <Aviso tom="erro">{dados.erro}</Aviso>
        </div>
      )}
      {aba === 'nova' ? (
        <NovaLinkagem aberto={abertoAtual} aoEnviar={setAberto} aoNova={() => setAberto(null)} />
      ) : (
        <div className="mx-auto max-w-[1000px]">
          <MinhasLinkagens
            itens={dados.itens}
            carregando={dados.carregando}
            aoAbrir={(l) => {
              setAberto(l)
              setAba('nova')
            }}
          />
        </div>
      )}
    </Pagina>
  )
}
