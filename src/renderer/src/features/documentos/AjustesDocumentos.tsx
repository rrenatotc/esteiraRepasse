// Ajustes do repasse para os documentos: pastas da rede, empresa procuradora
// de cada loja (muda o CNPJ do acordo) e o texto dos modelos.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { marcadoresDoModelo, type BasePasta } from '@shared/documentos'
import { Button } from '@renderer/components/ui/button'
import { Campo, Input } from '@renderer/components/ui/campo'
import { AreaTexto, Mensagem, Selecao } from '@renderer/features/vendas/componentes'
import { mensagemErro } from '@renderer/lib/erros'
import {
  definirEmpresaDaLoja,
  listarEmpresas,
  listarLojasComEmpresa,
  listarContatos,
  listarModelos,
  salvarContato,
  type Contato,
  salvarEmpresa,
  salvarModelo,
  type Empresa,
  type Modelo
} from './api'
import { CHAVES_DOCUMENTOS } from './useDocumentosRepasse'

const PASTAS: { base: BasePasta; rotulo: string; ajuda: string }[] = [
  {
    base: 'repasse',
    rotulo: 'Pasta do Repasse',
    ajuda: 'Onde ficam as pastas dos carros. Os PDFs do Bravos são salvos em _Entrada, dentro dela.'
  },
  {
    base: 'lojistas',
    rotulo: 'Documentos dos lojistas',
    ajuda: 'Contrato social e documentos de cada lojista. O app só lê.'
  },
  {
    base: 'procuracoes',
    rotulo: 'Procurações dos clientes',
    ajuda: 'O app procura a placa nos nomes dos arquivos. Só lê.'
  }
]

export function PastasDocumentos(): React.JSX.Element {
  const queryClient = useQueryClient()
  const status = useQuery({
    queryKey: CHAVES_DOCUMENTOS.status,
    queryFn: () => window.esteira.documentos.status()
  })
  const escolher = useMutation({
    mutationFn: (base: BasePasta) => window.esteira.documentos.escolherPasta(base),
    onSuccess: (novo) => {
      if (novo) queryClient.setQueryData(CHAVES_DOCUMENTOS.status, novo)
      void queryClient.invalidateQueries({ queryKey: ['documentos'] })
    }
  })
  return (
    <div className="flex flex-col gap-4">
      {PASTAS.map(({ base, rotulo, ajuda }) => (
        <div key={base} className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-vw">{rotulo}</span>
          <div className="flex items-center gap-3">
            <code className="min-w-0 flex-1 truncate rounded-xl border border-linha bg-nevoa px-3.5 py-2 text-[13px] text-vw">
              {status.data?.[base] ?? '…'}
            </code>
            <Button
              variante="secundario"
              onClick={() => escolher.mutate(base)}
              disabled={escolher.isPending}
            >
              Escolher pasta
            </Button>
          </div>
          <span className="text-[13px] text-grafite">{ajuda}</span>
        </div>
      ))}
      {status.data && (
        <p
          role="status"
          className={
            status.data.acessivel
              ? 'text-[13px] text-status-faturada'
              : 'text-[13px] text-alerta-parado'
          }
        >
          {status.data.acessivel
            ? status.data.observando
              ? 'Pasta acessível. Observando a _Entrada: PDFs novos são arquivados sozinhos.'
              : 'Pasta acessível.'
            : 'A pasta do Repasse não está acessível neste computador. Confira se a unidade de rede está conectada.'}
        </p>
      )}
      {escolher.isError && <Mensagem tom="erro">{mensagemErro(escolher.error)}</Mensagem>}
    </div>
  )
}

const VAZIA = { razao_social: '', cnpj: '', procuradores: '', cidade: 'Novo Hamburgo' }

function FormEmpresa({
  empresa,
  onFechar
}: {
  empresa: Empresa | null
  onFechar: () => void
}): React.JSX.Element {
  const queryClient = useQueryClient()
  const [f, setF] = useState(empresa ?? VAZIA)
  const salvar = useMutation({
    mutationFn: () => salvarEmpresa({ ...f, id: empresa?.id }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documentos'] })
      onFechar()
    }
  })
  const valido = f.razao_social.trim() !== '' && f.cnpj.replace(/\D/g, '').length === 14
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-linha bg-nevoa p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valido) salvar.mutate()
      }}
    >
      <div className="grid grid-cols-[1fr_200px] gap-3">
        <Campo rotulo="Razão social (como sai no acordo)">
          {(p) => (
            <Input
              {...p}
              autoFocus
              value={f.razao_social}
              onChange={(e) => setF({ ...f, razao_social: e.target.value.toUpperCase() })}
            />
          )}
        </Campo>
        <Campo rotulo="CNPJ">
          {(p) => (
            <Input
              {...p}
              className="numeros"
              placeholder="00.000.000/0000-00"
              value={f.cnpj}
              onChange={(e) => setF({ ...f, cnpj: e.target.value })}
            />
          )}
        </Campo>
      </div>
      <Campo
        rotulo="Demais procuradores"
        ajuda='Texto que vem depois do CNPJ, começando com "ou". Ex.: ou FULANA DE TAL cadastrada no CPF sob n° 000.000.000-00'
      >
        {(p) => (
          <AreaTexto
            {...p}
            className="min-h-16"
            value={f.procuradores}
            onChange={(e) => setF({ ...f, procuradores: e.target.value })}
          />
        )}
      </Campo>
      <div className="max-w-xs">
        <Campo rotulo="Cidade da assinatura">
          {(p) => (
            <Input
              {...p}
              value={f.cidade}
              onChange={(e) => setF({ ...f, cidade: e.target.value })}
            />
          )}
        </Campo>
      </div>
      {salvar.isError && <Mensagem tom="erro">{mensagemErro(salvar.error)}</Mensagem>}
      <div className="flex gap-2">
        <Button type="submit" tamanho="sm" disabled={!valido || salvar.isPending}>
          {salvar.isPending ? 'Salvando…' : 'Salvar empresa'}
        </Button>
        <Button tamanho="sm" variante="fantasma" onClick={onFechar}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}

export function EmpresasAcordo(): React.JSX.Element {
  const queryClient = useQueryClient()
  const empresas = useQuery({ queryKey: ['documentos', 'empresas'], queryFn: listarEmpresas })
  const lojas = useQuery({
    queryKey: ['documentos', 'lojas-empresa'],
    queryFn: listarLojasComEmpresa
  })
  const [editando, setEditando] = useState<Empresa | 'nova' | null>(null)
  const ligar = useMutation({
    mutationFn: (p: { loja: number; empresa: number | null }) =>
      definirEmpresaDaLoja(p.loja, p.empresa),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['documentos'] })
  })
  const semEmpresa = lojas.data?.filter((l) => !l.empresa_acordo_id).length ?? 0

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-grafite">
        O acordo sai em nome da empresa que vendeu o carro. Cadastre cada empresa uma vez e diga
        qual vale para cada loja.
      </p>
      <ul className="flex flex-col divide-y divide-linha overflow-hidden rounded-2xl border border-linha bg-white">
        {empresas.data?.map((e) => (
          <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-vw">{e.razao_social}</span>
              <span className="numeros block text-[13px] text-grafite">
                {e.cnpj} · {e.cidade}
              </span>
            </span>
            <Button variante="fantasma" tamanho="sm" onClick={() => setEditando(e)}>
              Editar
            </Button>
          </li>
        ))}
      </ul>
      {editando ? (
        <FormEmpresa
          key={editando === 'nova' ? 'nova' : editando.id}
          empresa={editando === 'nova' ? null : editando}
          onFechar={() => setEditando(null)}
        />
      ) : (
        <div>
          <Button variante="secundario" tamanho="sm" onClick={() => setEditando('nova')}>
            Cadastrar empresa
          </Button>
        </div>
      )}

      <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2">
        {lojas.data?.map((l) => (
          <label key={l.id} className="grid grid-cols-[130px_1fr] items-center gap-2 text-[13px]">
            <span className="truncate">
              <span className="numeros">{l.codigo}</span> {l.nome}
            </span>
            <Selecao
              className="h-9"
              value={l.empresa_acordo_id ?? ''}
              disabled={ligar.isPending}
              onChange={(e) =>
                ligar.mutate({
                  loja: l.id,
                  empresa: e.target.value ? Number(e.target.value) : null
                })
              }
            >
              <option value="">Sem empresa</option>
              {empresas.data?.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.razao_social}
                </option>
              ))}
            </Selecao>
          </label>
        ))}
      </div>
      {semEmpresa > 0 && (
        <p className="text-[13px] text-alerta-parado">
          {semEmpresa} {semEmpresa === 1 ? 'loja ainda está' : 'lojas ainda estão'} sem empresa: o
          acordo delas abre com esses campos em branco.
        </p>
      )}
      {(empresas.isError || lojas.isError || ligar.isError) && (
        <Mensagem tom="erro">{mensagemErro(empresas.error ?? lojas.error ?? ligar.error)}</Mensagem>
      )}
    </div>
  )
}

const NOME_MODELO: Record<string, string> = {
  acordo: 'Procuração de acordo (DUT verde)',
  requerimento: 'Requerimento da ATPV (documento digital)'
}

function EditorModelo({ modelo }: { modelo: Modelo }): React.JSX.Element {
  const queryClient = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const [titulo, setTitulo] = useState(modelo.titulo)
  const [texto, setTexto] = useState(modelo.texto)
  const salvar = useMutation({
    mutationFn: () => salvarModelo(modelo.chave, titulo, texto),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documentos', 'modelos'] })
      setAberto(false)
    }
  })
  if (!aberto) {
    return (
      <div className="flex items-center justify-between gap-3 py-2.5">
        <span className="font-medium text-vw">{NOME_MODELO[modelo.chave] ?? modelo.chave}</span>
        <Button variante="fantasma" tamanho="sm" onClick={() => setAberto(true)}>
          Editar texto
        </Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-linha bg-nevoa p-4">
      <p className="font-semibold text-vw">{NOME_MODELO[modelo.chave] ?? modelo.chave}</p>
      <Campo rotulo="Título">
        {(p) => <Input {...p} value={titulo} onChange={(e) => setTitulo(e.target.value)} />}
      </Campo>
      <Campo
        rotulo="Texto"
        ajuda={`O que está entre chaves é trocado pelos dados da venda. Em uso: ${
          marcadoresDoModelo(texto)
            .map((m) => `{{${m}}}`)
            .join(' ') || 'nenhum'
        }`}
      >
        {(p) => (
          <AreaTexto
            {...p}
            className="min-h-64 font-serif"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={10_000}
          />
        )}
      </Campo>
      {salvar.isError && <Mensagem tom="erro">{mensagemErro(salvar.error)}</Mensagem>}
      <div className="flex gap-2">
        <Button
          tamanho="sm"
          onClick={() => salvar.mutate()}
          disabled={salvar.isPending || texto.trim() === ''}
        >
          {salvar.isPending ? 'Salvando…' : 'Salvar modelo'}
        </Button>
        <Button
          tamanho="sm"
          variante="fantasma"
          onClick={() => {
            setTitulo(modelo.titulo)
            setTexto(modelo.texto)
            setAberto(false)
          }}
        >
          Cancelar
        </Button>
      </div>
    </div>
  )
}

export function ModelosDocumento(): React.JSX.Element {
  const modelos = useQuery({ queryKey: ['documentos', 'modelos'], queryFn: listarModelos })
  return (
    <div className="flex flex-col divide-y divide-linha">
      {modelos.isError && <Mensagem tom="erro">{mensagemErro(modelos.error)}</Mensagem>}
      {modelos.data?.map((m) => (
        <EditorModelo key={`${m.chave}-${m.updated_at}`} modelo={m} />
      ))}
    </div>
  )
}

const NOME_CONTATO: Record<string, string> = {
  despachante: 'Despachante',
  diretoria: 'Diretoria',
  teste: 'Teste: avisos para'
}

function LinhaContato({ contato }: { contato: Contato }): React.JSX.Element {
  const queryClient = useQueryClient()
  const [nome, setNome] = useState(contato.nome)
  const [telefone, setTelefone] = useState(contato.telefone ?? '')
  const salvar = useMutation({
    mutationFn: () => salvarContato(contato.chave, nome, telefone),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['documentos', 'contatos'] })
  })
  const mudou = nome !== contato.nome || telefone !== (contato.telefone ?? '')
  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-[110px_1fr_180px_auto] items-center gap-2">
        <span className="text-[13px] font-semibold text-vw">
          {NOME_CONTATO[contato.chave] ?? contato.chave}
        </span>
        <Input
          aria-label="Nome"
          placeholder="Nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <Input
          aria-label="WhatsApp"
          className="numeros"
          placeholder="(51) 99999-0000"
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
        />
        <Button
          variante="secundario"
          tamanho="sm"
          onClick={() => salvar.mutate()}
          disabled={!mudou || salvar.isPending}
        >
          Salvar
        </Button>
      </div>
      {telefone.trim() !== '' && !contato.whatsapp && !mudou && (
        <p className="text-[13px] text-alerta-parado">Número inválido: use DDD + número.</p>
      )}
      {salvar.isError && <Mensagem tom="erro">{mensagemErro(salvar.error)}</Mensagem>}
    </div>
  )
}

export function ContatosProcesso(): React.JSX.Element {
  const contatos = useQuery({ queryKey: ['documentos', 'contatos'], queryFn: listarContatos })
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-grafite">
        Para onde vai o lote de procurações pelo WhatsApp. Com um número em <b>Teste</b>, todo aviso
        de prazo vai para ele em vez do lojista; apague o número para voltar ao normal.
      </p>
      {contatos.isError && <Mensagem tom="erro">{mensagemErro(contatos.error)}</Mensagem>}
      {contatos.data?.map((c) => (
        <LinhaContato key={`${c.chave}-${c.updated_at}`} contato={c} />
      ))}
    </div>
  )
}
