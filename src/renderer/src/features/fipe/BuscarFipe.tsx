// FIPE do campo da planilha: com o campo vazio, busca sozinha ao abrir. Acha o
// carro pela descrição do Bravos, preenche o valor do mês e mostra o do mês
// anterior. Quando mais de uma versão serve, o vendedor escolhe.
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { variacaoFipe, type CandidatoFipe, type PrecoFipe, type VeiculoFipe } from '@shared/fipe'
import { Button } from '@renderer/components/ui/button'
import { Mensagem, Selecao } from '@renderer/features/vendas/componentes'
import { mensagemErro } from '@renderer/lib/erros'
import { nomeMesFipe, reaisFipe } from './api'

export function BuscarFipe({
  veiculo,
  automatico,
  onValor
}: {
  veiculo: VeiculoFipe
  /** Busca ao montar (campo FIPE ainda vazio). */
  automatico: boolean
  /** Valor em reais do mês mais recente. */
  onValor: (valor: number) => void
}): React.JSX.Element {
  const [preco, setPreco] = useState<{ atual: PrecoFipe; anterior: PrecoFipe | null } | null>(null)

  const buscar = useMutation({
    mutationFn: () => window.esteira.fipe.doVeiculo(veiculo),
    onSuccess: (r) => {
      if (r.ok) {
        setPreco({ atual: r.atual, anterior: r.anterior })
        onValor(r.atual.valor)
      } else setPreco(null)
    }
  })
  const escolher = useMutation({
    mutationFn: (c: CandidatoFipe) => window.esteira.fipe.comparar(buscar.data!.referencia, c),
    onSuccess: (r, c) => {
      if (r.atual) {
        if (veiculo.anoModelo)
          void window.esteira.fipe.lembrar(veiculo.descricao, veiculo.anoModelo, c)
        setPreco({ atual: r.atual, anterior: r.anterior })
        onValor(r.atual.valor)
      }
    }
  })
  const disparou = useRef(false)
  useEffect(() => {
    if (automatico && !disparou.current) {
      disparou.current = true
      buscar.mutate()
    }
  }, [automatico, buscar])
  const candidatos = buscar.data?.candidatos ?? []
  const variacao = preco ? variacaoFipe(preco.atual.valor, preco.anterior?.valor) : null

  return (
    <div className="col-span-2 -mt-2 flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <Button variante="secundario" onClick={() => buscar.mutate()} disabled={buscar.isPending}>
          {buscar.isPending ? 'Buscando na FIPE…' : buscar.data ? 'Buscar de novo' : 'Buscar FIPE'}
        </Button>
        <span className="truncate text-[13px] text-grafite">{veiculo.descricao}</span>
      </div>
      {buscar.isError && <Mensagem tom="erro">{mensagemErro(buscar.error)}</Mensagem>}
      {buscar.data && !buscar.data.ok && <Mensagem tom="alerta">{buscar.data.motivo}</Mensagem>}
      {buscar.data && candidatos.length > 1 && (
        <Selecao
          aria-label="Versão na FIPE"
          defaultValue=""
          onChange={(e) => {
            const c = candidatos.find((x) => `${x.modelo}|${x.ano}` === e.target.value)
            if (c) escolher.mutate(c)
          }}
        >
          <option value="">
            {buscar.data.ok ? 'Não é essa versão? Escolha outra…' : 'Escolha a versão'}
          </option>
          {candidatos.map((c) => (
            <option key={`${c.modelo}|${c.ano}`} value={`${c.modelo}|${c.ano}`}>
              {c.nome}
            </option>
          ))}
        </Selecao>
      )}
      {escolher.isError && <Mensagem tom="erro">{mensagemErro(escolher.error)}</Mensagem>}
      {preco && (
        <p className="numeros text-[13px] text-grafite">
          <span className="text-tinta">{preco.atual.modelo}</span> · {nomeMesFipe(preco.atual.mes)}:{' '}
          {reaisFipe(preco.atual.valor)}
          {preco.anterior && (
            <>
              {' '}
              · {nomeMesFipe(preco.anterior.mes)}: {reaisFipe(preco.anterior.valor)}
              {variacao !== null &&
                ` (${variacao > 0 ? '+' : ''}${variacao.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%)`}
            </>
          )}
        </p>
      )}
    </div>
  )
}
