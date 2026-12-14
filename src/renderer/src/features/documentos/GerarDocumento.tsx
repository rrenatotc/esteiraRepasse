// Conferir e gerar: o acordo (DUT verde) ou o requerimento (documento digital)
// abre preenchido; cada campo pode ser corrigido antes de virar Word.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { useMemo, useState } from 'react'
import { formatarDocumento } from '@shared/documento'
import {
  camposFaltando,
  dataPorExtenso,
  marcadoresDoModelo,
  nomeSeguro,
  preencherModelo
} from '@shared/documentos'
import { formatarBRL } from '@shared/moeda'
import { Button } from '@renderer/components/ui/button'
import { Campo, Input } from '@renderer/components/ui/campo'
import { Mensagem } from '@renderer/features/vendas/componentes'
import { mensagemErro } from '@renderer/lib/erros'
import {
  atualizarLojista,
  garantirPasta,
  listarDocumentos,
  listarModelos,
  registrarDocumento,
  type Processo
} from './api'

type Chave = 'acordo' | 'requerimento'

const ROTULO_CAMPO: Record<string, string> = {
  lojista: 'Lojista (como vai assinar)',
  tipo_documento: 'Tipo (CNPJ ou CPF)',
  documento: 'CNPJ/CPF do lojista',
  cidade: 'Cidade do lojista',
  uf: 'UF',
  endereco: 'Endereço do lojista',
  bairro: 'Bairro',
  cep: 'CEP',
  empresa: 'Empresa procuradora',
  empresa_cnpj: 'CNPJ da empresa',
  procuradores: 'Demais procuradores',
  empresa_cidade: 'Cidade da assinatura',
  veiculo: 'Marca/modelo',
  placa: 'Placa',
  chassi: 'Chassi',
  renavam: 'Renavam',
  numero_nf: 'Nota fiscal',
  data_nf: 'Data da nota',
  valor: 'Valor',
  data: 'Data do documento',
  data_curta: 'Data do documento',
  proprietario: 'Proprietário anterior (quem assina o requerimento)',
  proprietario_documento: 'CPF/CNPJ do proprietário anterior',
  email_vendedor: 'E-mail do vendedor',
  lojista_email: 'E-mail do lojista',
  complemento: 'Complemento'
}

// Campos largos ocupam a linha inteira.
const LARGOS = new Set([
  'lojista',
  'endereco',
  'empresa',
  'procuradores',
  'veiculo',
  'proprietario'
])

const br = (iso: string | null): string => (iso ? format(parseISO(iso), 'dd/MM/yyyy') : '')

const cepFormatado = (cep: string): string => {
  const d = cep.replace(/\D/g, '')
  return d.length === 8 ? `${d.slice(0, 2)}.${d.slice(2, 5)}-${d.slice(5)}` : cep
}

const campoTexto = (d: Record<string, unknown> | null | undefined, k: string): string =>
  typeof d?.[k] === 'string' ? (d[k] as string).trim() : ''

/** Só os campos que vieram preenchidos. */
const preenchidos = (valores: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(valores).filter(([, v]) => v.trim()))

/** Adquirente e endereço lidos da nota fiscal (só o que veio preenchido). */
function dadosDaNota(d: Record<string, unknown> | null): Record<string, string> {
  const t = (k: string): string => campoTexto(d, k)
  const doc = t('comprador_documento')
  const valores: Record<string, string> = {
    lojista: t('comprador_nome').toUpperCase(),
    documento: doc ? formatarDocumento(doc.replace(/\D/g, '')) : '',
    endereco: t('endereco').toUpperCase(),
    bairro: t('bairro').toUpperCase(),
    cep: t('cep') ? cepFormatado(t('cep')) : '',
    cidade: t('cidade').toUpperCase(),
    uf: t('uf').toUpperCase()
  }
  return Object.fromEntries(Object.entries(valores).filter(([, v]) => v))
}

function valoresIniciais(p: Processo, chave: Chave): Record<string, string> {
  const snap = (p.veiculo_snapshot ?? {}) as {
    marca?: string
    modelo?: string
    chassi?: string | null
  }
  const marca = p.veiculo?.marca ?? snap.marca ?? ''
  const modelo = p.veiculo?.modelo ?? snap.modelo ?? ''
  const empresa = p.loja?.empresa
  return {
    lojista: p.lojista?.razao_social ?? '',
    tipo_documento: p.lojista?.tipo === 'cpf' ? 'CPF' : 'CNPJ',
    documento: p.lojista ? formatarDocumento(p.lojista.documento) : '',
    cidade: (p.lojista?.cidade ?? '').toUpperCase(),
    uf: p.lojista?.uf ?? '',
    endereco: (p.lojista?.endereco ?? '').toUpperCase(),
    bairro: (p.lojista?.bairro ?? '').toUpperCase(),
    cep: p.lojista?.cep ?? '',
    empresa: empresa?.razao_social ?? '',
    empresa_cnpj: empresa?.cnpj ?? '',
    procuradores: empresa?.procuradores ?? '',
    empresa_cidade: empresa?.cidade ?? 'Novo Hamburgo',
    // Nos acordos atuais: "VW/SPACEFOX".
    // No requerimento vai só o modelo ("CRUZE").
    veiculo: (chave === 'acordo'
      ? [marca, modelo].filter(Boolean).join('/')
      : modelo || marca
    ).toUpperCase(),
    placa: p.placa,
    chassi: p.veiculo?.chassi ?? snap.chassi ?? '',
    renavam: p.veiculo?.renavam ?? '',
    numero_nf: p.numero_nf ?? '',
    data_nf: br(p.data_emissao_nf),
    valor: formatarBRL(p.valor_venda),
    data: dataPorExtenso(format(new Date(), 'yyyy-MM-dd')),
    data_curta: format(new Date(), 'dd/MM/yyyy'),
    // O proprietário anterior não está na Esteira: vem da procuração do cliente.
    proprietario: '',
    proprietario_documento: '',
    email_vendedor: 'VEICULOS1@CARBURGO.COM.BR',
    lojista_email:
      chave === 'requerimento' ? 'VEICULOS1@CARBURGO.COM.BR' : (p.lojista?.email ?? ''),
    complemento: ''
  }
}

export function GerarDocumento({
  processo,
  chave,
  onFechar
}: {
  processo: Processo
  chave: Chave
  onFechar: () => void
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const modelos = useQuery({
    queryKey: ['documentos', 'modelos'],
    queryFn: listarModelos,
    staleTime: 5 * 60_000
  })
  const modelo = modelos.data?.find((m) => m.chave === chave)
  // Gerar de novo: parte do que foi conferido da última vez, só a data é a de hoje.
  const anterior = useQuery({
    queryKey: ['documentos', 'lista', processo.id, 'gerar'],
    queryFn: () => listarDocumentos(processo.id),
    staleTime: 0
  })
  const snapshot = (processo.veiculo_snapshot ?? {}) as { chassi?: string | null }
  const chassiConhecido = processo.veiculo?.chassi ?? snapshot.chassi ?? null
  // Procuração, AFU e CRLV do cliente: quem vende, chassi, renavam e empresa procuradora.
  const procuracao = useQuery({
    queryKey: ['documentos', 'dados-procuracao', processo.placa, chassiConhecido, processo.pasta],
    queryFn: () =>
      window.esteira.documentos.dadosProcuracao({
        placa: processo.placa,
        chassi: chassiConhecido,
        pasta: processo.pasta
      }),
    staleTime: 5 * 60_000
  })
  const [editados, setEditados] = useState<Record<string, string>>({})
  const valores = useMemo(() => {
    const ultimo = [...(anterior.data ?? [])].reverse().find((d) => d.tipo === chave)
    const iniciais = valoresIniciais(processo, chave)
    // Requerimento: adquirente e endereço vêm da nota fiscal; quem requer, da procuração.
    const nf = [...(anterior.data ?? [])].reverse().find((d) => d.tipo === 'nota_fiscal')
    const dadosNf = nf?.dados as Record<string, unknown> | null | undefined
    const daNota = chave === 'requerimento' && nf ? dadosDaNota(dadosNf ?? null) : {}
    const cliente = procuracao.data
    // Chassi e renavam: cadastro do carro, senão a nota, senão procuração/AFU/CRLV.
    const doCarro = preenchidos({
      chassi: iniciais.chassi || campoTexto(dadosNf, 'chassi') || (cliente?.chassi ?? ''),
      renavam: iniciais.renavam || campoTexto(dadosNf, 'renavam') || (cliente?.renavam ?? '')
    })
    // Empresa procuradora: a filial que emitiu a nota (é quem vendeu); senão a
    // da procuração do cliente; senão a cadastrada para a loja.
    const procuradora = cliente?.procuradora
    const cnpj = campoTexto(dadosNf, 'emitente_cnpj') || (procuradora?.cnpj ?? '')
    const raiz = (c: string): string => c.replace(/\D/g, '').slice(0, 8)
    const daLoja = processo.loja?.empresa
    const daEmpresa = cnpj
      ? preenchidos({
          empresa:
            daLoja && raiz(daLoja.cnpj) === raiz(cnpj)
              ? daLoja.razao_social
              : campoTexto(dadosNf, 'emitente_nome') || (procuradora?.nome ?? ''),
          empresa_cnpj: cnpj
        })
      : !daLoja && procuradora
        ? preenchidos({ empresa: procuradora.nome })
        : {}
    const doCliente =
      chave === 'requerimento' && cliente
        ? preenchidos({
            proprietario: cliente.nome ?? '',
            proprietario_documento: cliente.documento ?? ''
          })
        : {}
    // O que foi conferido na última geração; campo deixado em branco não apaga o que achou agora.
    const conferidos = preenchidos({
      ...((ultimo?.dados as { campos?: Record<string, string> } | null)?.campos ?? {})
    })
    delete conferidos.data
    delete conferidos.data_curta
    return {
      ...iniciais,
      ...daNota,
      ...doCarro,
      ...daEmpresa,
      ...doCliente,
      ...conferidos,
      ...editados
    }
  }, [anterior.data, chave, editados, processo, procuracao.data])
  const editar = (campo: string, valor: string): void =>
    setEditados({ ...editados, [campo]: valor })
  const [texto, setTexto] = useState<string | null>(null) // null: segue os campos; string: editado à mão

  const campos = useMemo(() => (modelo ? marcadoresDoModelo(modelo.texto) : []), [modelo])
  const preenchido = modelo ? preencherModelo(modelo.texto, valores) : ''
  const final = texto ?? preenchido
  const faltando = modelo && texto === null ? camposFaltando(modelo.texto, valores) : []
  const semEmpresa = !valores.empresa?.trim()

  const gerar = useMutation({
    mutationFn: async () => {
      if (!modelo) throw new Error('Modelo do documento não encontrado.')
      const pasta = await garantirPasta(processo)
      if (chave === 'requerimento') {
        // Sai no arquivo original do repasse: formatação idêntica, só os dados mudam.
        const [dia = '', mes = '', ano = ''] = valores.data_curta.split('/')
        const arquivo = await window.esteira.documentos.gerarRequerimento({
          pasta,
          nome: `${nomeSeguro(`Requerimento ATPV - ${processo.placa}`)}.doc`,
          valores: { ...valores, valor: valores.valor.replace(/^R\$\s*/, ''), dia, mes, ano }
        })
        await registrarDocumento({
          demanda: processo.id,
          tipo: chave,
          arquivo,
          dados: { campos: valores }
        })
        return arquivo
      }
      const base = chave === 'acordo' ? 'Acordo' : 'Requerimento ATPV'
      const nome = `${nomeSeguro(`${base} - ${valores.veiculo.replace(/\//g, ' ') || processo.placa}`)}.docx`
      const arquivo = await window.esteira.documentos.gerar({
        pasta,
        nome,
        titulo: modelo.titulo,
        texto: final
      })
      await registrarDocumento({
        demanda: processo.id,
        tipo: chave,
        arquivo,
        dados: { campos: valores }
      })
      // O que foi corrigido aqui já fica no cadastro para a próxima venda.
      if (processo.lojista) {
        const l = processo.lojista
        const novo = {
          endereco: l.endereco ?? (valores.endereco.trim() || null),
          bairro: l.bairro ?? (valores.bairro.trim() || null),
          cep: l.cep ?? (valores.cep.replace(/\D/g, '') || null),
          cidade: l.cidade ?? (valores.cidade.trim() || null)
        }
        if (
          novo.endereco !== l.endereco ||
          novo.bairro !== l.bairro ||
          novo.cep !== l.cep ||
          novo.cidade !== l.cidade
        ) {
          await atualizarLojista(l.id, novo).catch(() => undefined)
        }
      }
      return arquivo
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documentos'] })
      onFechar()
    }
  })

  const titulo = chave === 'acordo' ? 'Procuração de acordo' : 'Requerimento da ATPV'

  return (
    <div
      className="animate-surgir fixed inset-0 z-40 flex items-stretch justify-center bg-vw/45 p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <div className="flex w-full max-w-[1180px] flex-col overflow-hidden rounded-3xl bg-white shadow-[0_30px_80px_-20px_rgba(0,30,80,0.55)]">
        <header className="flex items-center justify-between gap-3 border-b border-linha px-6 py-4">
          <div>
            <h2 className="font-display text-[20px] font-semibold tracking-tight text-vw">{titulo}</h2>
            <p className="text-[13px] text-grafite">
              Confira os dados, corrija o que estiver errado e gere o Word na pasta do carro. Depois
              ele ainda abre no Word para ajustes.
            </p>
          </div>
          <Button variante="fantasma" onClick={onFechar}>
            Fechar
          </Button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="min-h-0 overflow-auto border-r border-linha px-6 py-5">
            {modelos.isError && <Mensagem tom="erro">{mensagemErro(modelos.error)}</Mensagem>}
            {semEmpresa && (
              <div className="mb-3">
                <Mensagem tom="alerta">
                  A loja {processo.loja?.codigo} ainda não tem empresa procuradora. Preencha abaixo
                  desta vez e cadastre em Ajustes para as próximas.
                </Mensagem>
              </div>
            )}
            <p className="mb-3 text-[12px] text-grafite">
              {procuracao.isLoading
                ? 'Procurando procuração, AFU e CRLV do cliente…'
                : procuracao.data
                  ? `Lido de: ${procuracao.data.fontes.join(' · ')}`
                  : chave === 'requerimento'
                    ? 'Não achei procuração, AFU nem CRLV desta placa nas pastas: preencha quem requer à mão.'
                    : 'Não achei procuração, AFU nem CRLV desta placa nas pastas.'}{' '}
              {chave === 'requerimento' && 'Adquirente e endereço vêm da nota fiscal. '}
              Tudo pode ser corrigido.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {campos.map((campo) => (
                <div key={campo} className={LARGOS.has(campo) ? 'col-span-2' : undefined}>
                  <Campo
                    rotulo={ROTULO_CAMPO[campo] ?? campo}
                    erro={faltando.includes(campo) ? 'Falta preencher.' : undefined}
                  >
                    {(p) => (
                      <Input
                        {...p}
                        value={valores[campo] ?? ''}
                        disabled={texto !== null}
                        onChange={(e) => editar(campo, e.target.value)}
                      />
                    )}
                  </Campo>
                </div>
              ))}
            </div>
          </div>

          <div className="flex min-h-0 flex-col bg-nevoa px-6 py-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-[13px] font-semibold text-vw">Texto final</span>
              {chave === 'requerimento' ? (
                <span className="text-[12px] text-grafite">
                  Sai no modelo original do repasse; ajustes finos no Word.
                </span>
              ) : texto === null ? (
                <button
                  className="text-[13px] font-semibold text-vw-acao hover:underline"
                  onClick={() => setTexto(preenchido)}
                >
                  Editar o texto à mão
                </button>
              ) : (
                <button
                  className="text-[13px] font-semibold text-vw-acao hover:underline"
                  onClick={() => setTexto(null)}
                >
                  Voltar aos campos (descarta a edição)
                </button>
              )}
            </div>
            <p className="mb-2 text-center text-[13px] font-medium tracking-wide">
              {modelo?.titulo}
            </p>
            {texto === null ? (
              <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-linha bg-white px-6 py-5 font-serif text-[15px] leading-relaxed whitespace-pre-wrap">
                {preenchido}
              </div>
            ) : (
              <textarea
                aria-label="Texto final do documento"
                className="min-h-0 flex-1 resize-none rounded-2xl border border-linha bg-white px-6 py-5 font-serif text-[15px] leading-relaxed focus-visible:border-vw-acao focus-visible:ring-4 focus-visible:ring-vw-acao/15 focus-visible:outline-none"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
              />
            )}
          </div>
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-linha px-6 py-4">
          <div className="min-w-0 flex-1">
            {gerar.isError && <Mensagem tom="erro">{mensagemErro(gerar.error)}</Mensagem>}
            {!gerar.isError && faltando.length > 0 && (
              <p className="text-[13px] text-alerta-parado">
                Falta preencher: {faltando.map((c) => ROTULO_CAMPO[c] ?? c).join(', ')}. No Word os
                espaços saem como ________.
              </p>
            )}
          </div>
          <Button variante="secundario" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            onClick={() => gerar.mutate()}
            disabled={!modelo || gerar.isPending || final.trim() === ''}
          >
            {gerar.isPending ? 'Gerando…' : 'Gerar Word'}
          </Button>
        </footer>
      </div>
    </div>
  )
}
