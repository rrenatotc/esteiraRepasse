import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { documentoValido, formatarDocumento, normalizarDocumento, tipoDocumento } from '@shared/documento'
import { formatarWhatsapp, mascararTelefone, normalizarWhatsapp } from '@shared/whatsapp'
import { Button, Girando } from '@renderer/components/ui/button'
import { Campo, Input } from '@renderer/components/ui/campo'
import { mensagemErro } from '@renderer/lib/erros'
import { buscarLojista, consultarCnpj, definirTelefoneLojista, procurarLojistas, type Lojista, type LojistaNovo } from './api'
import { Confirmacao, Mensagem, Rodape, TituloPasso } from './componentes'

export interface DadosLojista {
  documento: string
  lojista: Lojista | null
  novo: LojistaNovo | null
}

type Formulario = Pick<LojistaNovo, 'razao_social' | 'nome_fantasia' | 'cidade' | 'uf' | 'telefone' | 'email' | 'situacao_cadastral' | 'origem'>

const VAZIO: Formulario = {
  razao_social: '',
  nome_fantasia: null,
  cidade: null,
  uf: null,
  telefone: null,
  email: null,
  situacao_cadastral: null,
  origem: 'manual'
}

export function PassoLojista({
  inicial,
  onVoltar,
  onAvancar
}: {
  inicial: DadosLojista
  onVoltar: () => void
  onAvancar: (d: DadosLojista) => void
}): React.JSX.Element {
  const [documento, setDocumento] = useState(inicial.documento)
  const [form, setForm] = useState<Formulario>(inicial.novo ?? VAZIO)
  const [foneExistente, setFoneExistente] = useState('')
  const doc = normalizarDocumento(documento)
  const tipo = tipoDocumento(doc)
  const valido = documentoValido(doc)

  // Texto que não é documento: procura pelo nome entre os já cadastrados.
  const termoNome = !valido && !/^[\d.\-/\s]*$/.test(documento) ? documento.trim() : ''
  const sugestoes = useQuery({
    queryKey: ['venda', 'lojistas', termoNome],
    queryFn: () => procurarLojistas(termoNome),
    enabled: termoNome.length >= 2
  })

  const existente = useQuery({ queryKey: ['venda', 'lojista', doc], queryFn: () => buscarLojista(doc), enabled: valido })
  const cnpj = useQuery({
    queryKey: ['venda', 'cnpj', doc],
    queryFn: () => consultarCnpj(doc),
    enabled: valido && tipo === 'cnpj' && existente.data === null,
    staleTime: Infinity,
    retry: false
  })

  // Documento trocado: descarta o que foi preenchido para o anterior.
  useEffect(() => {
    if (doc !== inicial.documento) setForm(VAZIO)
    setFoneExistente('')
  }, [doc, inicial.documento])

  // Pré-preenche com o que a BrasilAPI/OpenCNPJ devolveu.
  useEffect(() => {
    if (cnpj.data?.ok) {
      const { documento: _d, ...dados } = cnpj.data.dados
      setForm(dados)
    }
  }, [cnpj.data])

  const lojista = valido ? existente.data : undefined
  const precisaFormulario = valido && lojista === null && (tipo === 'cpf' || !cnpj.isPending)
  // O aviso de prazo vai pelo WhatsApp: sem número válido não segue.
  const faltaFone = !!lojista && !lojista.whatsapp
  const foneNovoOk = !!normalizarWhatsapp(form.telefone)
  const podeAvancar =
    (!!lojista && (!faltaFone || !!normalizarWhatsapp(foneExistente))) ||
    (precisaFormulario && form.razao_social.trim() !== '' && foneNovoOk && (!form.uf || /^[A-Za-z]{2}$/.test(form.uf)))
  const salvarFone = useMutation({
    mutationFn: (l: Lojista) => definirTelefoneLojista(l.id, foneExistente)
  })

  const set = <K extends keyof Formulario>(k: K, v: string): void => setForm({ ...form, [k]: v === '' && k !== 'razao_social' ? null : v })

  async function avancar(e: FormEvent): Promise<void> {
    e.preventDefault()
    if (!podeAvancar || !tipo) return
    if (lojista && faltaFone) {
      const atualizado = await salvarFone.mutateAsync(lojista).catch(() => null)
      if (!atualizado) return
      onAvancar({ documento: doc, lojista: atualizado, novo: null })
      return
    }
    onAvancar({
      documento: doc,
      lojista: lojista ?? null,
      novo: lojista ? null : { ...form, tipo, documento: doc, razao_social: form.razao_social.trim() }
    })
  }

  const erroDocumento =
    tipo && !valido
      ? `${tipo === 'cpf' ? 'CPF' : 'CNPJ'} inválido. Confira os dígitos.`
      : !termoNome && doc.length > 0 && !tipo && doc.length >= 11
        ? 'Digite um CPF (11 dígitos) ou CNPJ (14 caracteres).'
        : undefined

  return (
    <form onSubmit={(e) => void avancar(e)} noValidate>
      <TituloPasso titulo="Quem está comprando?">
        Digite o nome de um lojista já cadastrado, ou o CPF/CNPJ. CNPJ novo é consultado na Receita automaticamente.
      </TituloPasso>

      <div className="max-w-[380px]">
        <Campo rotulo="Nome, CPF ou CNPJ" erro={erroDocumento}>
          {(p) => (
            <Input
              {...p}
              autoFocus
              className="numeros h-12 rounded-2xl text-[17px] tracking-wide"
              value={valido ? formatarDocumento(doc) : documento.toUpperCase()}
              onChange={(e) => setDocumento(e.target.value)}
              maxLength={80}
              placeholder="Nome do lojista ou 00.000.000/0000-00"
            />
          )}
        </Campo>
      </div>

      {termoNome.length >= 2 && (
        <div className="mt-3 max-w-[520px]">
          {sugestoes.isPending && (
            <p className="flex items-center gap-2 text-suave">
              <Girando /> Procurando lojistas…
            </p>
          )}
          {sugestoes.isError && <Mensagem tom="erro">{mensagemErro(sugestoes.error)}</Mensagem>}
          {sugestoes.data?.length === 0 && (
            <p className="text-suave">Nenhum lojista cadastrado com esse nome. Digite o CPF ou CNPJ para cadastrar.</p>
          )}
          {!!sugestoes.data?.length && (
            <ul className="divide-y divide-linha overflow-hidden rounded-2xl border border-linha bg-superficie" aria-label="Lojistas cadastrados">
              {sugestoes.data.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => setDocumento(l.documento)}
                    className="flex w-full flex-col items-start px-4 py-2.5 text-left transition-colors hover:bg-superficie-selecionada focus-visible:bg-superficie-selecionada"
                  >
                    <span className="font-semibold text-vw">{l.razao_social}</span>
                    <span className="numeros text-[13px] text-suave">
                      {[formatarDocumento(l.documento), l.nome_fantasia, l.cidade && `${l.cidade}${l.uf ? `/${l.uf}` : ''}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-col gap-4">
        {existente.isError && <Mensagem tom="erro">{mensagemErro(existente.error)}</Mensagem>}
        {valido && existente.isPending && (
          <p className="flex items-center gap-2 text-suave">
            <Girando /> Procurando no cadastro…
          </p>
        )}
        {lojista && (
          <Confirmacao titulo={lojista.razao_social}>
            {[
              formatarDocumento(lojista.documento),
              lojista.nome_fantasia,
              lojista.cidade && `${lojista.cidade}${lojista.uf ? `/${lojista.uf}` : ''}`,
              lojista.whatsapp && `WhatsApp ${formatarWhatsapp(lojista.whatsapp)}`
            ]
              .filter(Boolean)
              .join(' · ')}
          </Confirmacao>
        )}
        {faltaFone && (
          <div className="animate-surgir flex max-w-[380px] flex-col gap-3">
            <Mensagem tom="alerta">Esse lojista está sem WhatsApp. Informe o número: o aviso de prazo vai para ele.</Mensagem>
            <Campo
              rotulo="WhatsApp do lojista"
              erro={foneExistente.length >= 14 && !normalizarWhatsapp(foneExistente) ? 'Número inválido. Use DDD + número.' : undefined}
            >
              {(p) => (
                <Input
                  {...p}
                  className="numeros"
                  inputMode="tel"
                  placeholder="(11) 98765-4321"
                  value={foneExistente}
                  onChange={(e) => setFoneExistente(mascararTelefone(e.target.value))}
                />
              )}
            </Campo>
            {salvarFone.isError && <Mensagem tom="erro">{mensagemErro(salvarFone.error)}</Mensagem>}
          </div>
        )}
        {valido && lojista === null && tipo === 'cnpj' && cnpj.isPending && (
          <p className="flex items-center gap-2 text-suave">
            <Girando /> Consultando o CNPJ na Receita…
          </p>
        )}

        {precisaFormulario && (
          <div className="animate-surgir flex flex-col gap-4">
            {tipo === 'cnpj' && cnpj.data?.ok && (
              <Mensagem tom="info">Dados encontrados na Receita. Confira antes de seguir.</Mensagem>
            )}
            {tipo === 'cnpj' && cnpj.data && !cnpj.data.ok && <Mensagem tom="alerta">{cnpj.data.mensagem}</Mensagem>}
            {form.situacao_cadastral && form.situacao_cadastral.toUpperCase() !== 'ATIVA' && (
              <Mensagem tom="alerta">Situação na Receita: {form.situacao_cadastral}. Confirme com o repasse antes de vender.</Mensagem>
            )}
            {tipo === 'cpf' && <Mensagem tom="info">CPF válido e ainda não cadastrado. Digite o nome do comprador.</Mensagem>}
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Campo rotulo={tipo === 'cpf' ? 'Nome completo' : 'Razão social'}>
                  {(p) => <Input {...p} value={form.razao_social} onChange={(e) => set('razao_social', e.target.value)} />}
                </Campo>
              </div>
              {tipo === 'cnpj' && (
                <Campo rotulo="Nome fantasia">
                  {(p) => <Input {...p} value={form.nome_fantasia ?? ''} onChange={(e) => set('nome_fantasia', e.target.value)} />}
                </Campo>
              )}
              <Campo
                rotulo="WhatsApp"
                ajuda="Obrigatório: o aviso de prazo vai para esse número."
                erro={form.telefone && form.telefone.length >= 14 && !foneNovoOk ? 'Número inválido. Use DDD + número.' : undefined}
              >
                {(p) => (
                  <Input
                    {...p}
                    className="numeros"
                    inputMode="tel"
                    placeholder="(11) 98765-4321"
                    value={form.telefone ?? ''}
                    onChange={(e) => set('telefone', mascararTelefone(e.target.value))}
                  />
                )}
              </Campo>
              <div className="grid grid-cols-[1fr_72px] gap-4">
                <Campo rotulo="Cidade">
                  {(p) => <Input {...p} value={form.cidade ?? ''} onChange={(e) => set('cidade', e.target.value)} />}
                </Campo>
                <Campo rotulo="UF">
                  {(p) => <Input {...p} maxLength={2} value={form.uf ?? ''} onChange={(e) => set('uf', e.target.value.toUpperCase())} />}
                </Campo>
              </div>
            </div>
          </div>
        )}
      </div>

      <Rodape>
        <Button variante="fantasma" onClick={onVoltar}>
          Voltar
        </Button>
        <Button type="submit" tamanho="lg" disabled={!podeAvancar || salvarFone.isPending}>
          {salvarFone.isPending && <Girando />}
          {salvarFone.isPending ? 'Salvando…' : 'Continuar'}
        </Button>
      </Rodape>
    </form>
  )
}
