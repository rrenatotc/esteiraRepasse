// Prévia visual das telas logadas SEM tocar no servidor: abre o app buildado
// (out/), intercepta toda chamada ao Supabase e responde com dados de exemplo.
// Uso: npx electron-vite build && node scripts/previa-telas.mts [pasta-saida]
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { _electron as electron, type Page, type Route } from 'playwright'

const saida = process.argv[2] ?? 'previa-telas'
mkdirSync(saida, { recursive: true })

// ---------- dados de exemplo ----------
const agora = Date.now()
const h = (horas: number): string => new Date(agora - horas * 3_600_000).toISOString()
const LOJAS = [
  ['2.1', 'Novo Hamburgo'], ['2.2', 'São Leopoldo'], ['2.3', 'Sapiranga'], ['2.4', 'Gravataí'],
  ['2.5', 'Shopping'], ['2.6', 'Perimetral'], ['3.2', 'Kia'], ['4.1', 'Premiere NH'],
  ['4.2', 'Premiere Canoas'], ['5.1', 'Eiffel'], ['6.1', 'Unidos'], ['7.1', 'HUWU']
].map(([codigo, nome], i) => ({ id: i + 1, codigo, nome, ativa: true, created_at: h(9000), empresa_acordo_id: 1 }))

const EU = '00000000-0000-4000-8000-000000000001'
const papelAtual = (process.env.PAPEL ?? 'repasse') as 'repasse' | 'vendedor' | 'gestor' | 'documentos'
const PERFIS = [
  { id: EU, nome: 'Renato Tavares', email: 'renato@carburgo.com.br', papel: papelAtual, loja_id: 1, ativo: true },
  { id: 'u2', nome: 'Carla Souza', email: 'carla@carburgo.com.br', papel: 'vendedor', loja_id: 9, ativo: true },
  { id: 'u3', nome: 'Diego Martins', email: 'diego@carburgo.com.br', papel: 'vendedor', loja_id: 2, ativo: true },
  { id: 'u4', nome: 'Roberta Lima', email: 'roberta@carburgo.com.br', papel: 'documentos', loja_id: null, ativo: true },
  { id: 'u5', nome: 'John Repasse', email: 'john.repasse@carburgo.com.br', papel: 'repasse', loja_id: null, ativo: true },
  { id: 'u6', nome: 'Bruno Alves', email: 'bruno.alves@carburgo.com.br', papel: 'vendedor', loja_id: 4, ativo: false },
  { id: 'u7', nome: 'Paula Reis', email: 'paula.reis@carburgo.com.br', papel: 'vendedor', loja_id: 11, ativo: false }
].map((p) => ({ ...p, created_at: h(500), updated_at: h(10), loja: LOJAS.find((l) => l.id === p.loja_id) ?? null }))

const LOJISTAS = [
  ['Auto Sul Veículos Ltda', 'Auto Sul', '12345678000190'],
  ['RS Multimarcas Eireli', 'RS Multi', '98765432000155'],
  ['Garagem 51 Comércio de Veículos', 'Garagem 51', '11222333000181'],
  ['Marcos Pereira', null, '12345678909']
].map(([razao_social, nome_fantasia, documento], i) => ({
  id: `l${i + 1}`, razao_social, nome_fantasia, documento, tipo: documento!.length > 11 ? 'pj' : 'pf',
  whatsapp: '51999990000', telefone: null, email: null, cidade: 'Porto Alegre', uf: 'RS', bairro: 'Centro', cep: '90000000',
  endereco: 'Av. Brasil, 100', situacao_cadastral: 'ATIVA', origem: 'manual', pasta_documentos: null,
  created_at: h(800), updated_at: h(20), created_by: EU
}))

const CARROS = [
  ['IVO1E69', 'VW', 'T-Cross Highline 250 TSI', 2022, 2023, 'Branco', 38000, 98_000],
  ['JDF4G39', 'VW', 'Polo Track 1.0', 2023, 2024, 'Prata', 21000, 74_500],
  ['QHT2A11', 'VW', 'Nivus Comfortline', 2021, 2022, 'Cinza', 52000, 89_900],
  ['IZK8C02', 'Kia', 'Sportage EX 2.0', 2019, 2020, 'Preto', 71000, 112_000],
  ['RBX5D77', 'VW', 'Saveiro Robust CS', 2020, 2021, 'Vermelho', 64000, 62_300],
  ['PUL3F48', 'VW', 'Virtus Highline', 2022, 2022, 'Azul', 33000, 95_400],
  ['IXA9H15', 'Fiat', 'Argo Drive 1.3', 2020, 2021, 'Branco', 58000, 58_700]
] as const
const STATUS = ['nova', 'nova', 'em_proposta', 'proposta_emitida', 'pendente', 'faturada', 'concluida'] as const
const DEMANDAS = CARROS.map(([placa, marca, modelo, af, am, cor, km, valor], i) => ({
  id: `d${i + 1}`, codigo: 1040 + i, placa, placa_busca: placa, status: STATUS[i], status_desde: h(3 + i * 17),
  created_at: h(5 + i * 30), updated_at: h(2 + i), valor_venda: valor, vendedor_id: i % 2 ? 'u3' : 'u2',
  responsavel_id: i > 1 ? EU : null, lojista_id: `l${(i % 4) + 1}`, loja_proposta_id: (i % 12) + 1, veiculo_id: `v${i + 1}`,
  veiculo_snapshot: { marca, modelo, ano_fabricacao: af, ano_modelo: am, cor, km, origem: 'estoque' },
  numero_proposta: i > 2 ? `PR-${20450 + i}` : null, data_emissao_proposta: i > 2 ? h(20) : null,
  numero_nf: i > 4 ? `${88120 + i}` : null, data_emissao_nf: i > 4 ? h(10) : null, data_liberacao: null,
  etapa_documento: i > 4 ? 'procuracao_enviada' : 'a_preparar', pre_documento: i === 3 ? 'dut_verde' : null, pre_documento_em: i === 3 ? h(20) : null, etapa_desde: h(8), motivo_ultimo: i === 4 ? 'Falta comprovante de endereço do lojista.' : null,
  observacao: null, observacao_autor: null, observacao_em: null, observacao_documento: null, pasta: null,
  lojista: LOJISTAS[i % 4], loja: LOJAS[i % 12], vendedor: { nome: i % 2 ? 'Diego Martins' : 'Carla Souza' },
  responsavel: i > 1 ? { nome: 'Renato Tavares' } : null,
  veiculo: { chassi: '9BWZZZ377VT004251', renavam: '01234567890', marca, modelo }
}))
const VEICULOS = CARROS.map(([placa, marca, modelo, af, am, cor, km], i) => ({
  id: `v${i + 1}`, placa, placa_busca: placa, marca, modelo, versao: null, ano_fabricacao: af, ano_modelo: am, cor, km,
  em_estoque: i < 5, dias_em_estoque: 12 + i * 9, filial_estoque: LOJAS[i % 12].nome, chassi: null, renavam: null,
  codigo_bravos: `${3300 + i}`, origem: 'importacao', dados_bravos: null, created_at: h(900), updated_at: h(5),
  created_by: null, saiu_do_estoque_em: null, ultima_importacao_id: 1
}))
const PLANILHA = DEMANDAS.slice(0, 6).map((d, i) => ({
  demanda_id: d.id, placa: d.placa, data_venda: h(30 * (i + 1)).slice(0, 10), veiculo: `${d.veiculo_snapshot.marca} ${d.veiculo_snapshot.modelo}`,
  ano: `${d.veiculo_snapshot.ano_fabricacao}/${d.veiculo_snapshot.ano_modelo}`, lojista: d.lojista.razao_social,
  valor_vendido: d.valor_venda, valor_compra: d.valor_venda - 4500, fipe: d.valor_venda + 3000, transf_margem: 4500,
  vendedor_id: d.vendedor_id, repassador: 'Renato', anunciante: null, classificacao: 'A', tipo_venda: 'Repasse',
  dias_estoque: 20 + i, faturado: i > 2 ? 'Sim' : 'Não', excluida_em: null, motivo_exclusao: null,
  created_at: h(30), updated_at: h(3), updated_by: EU
}))
const origem = (placa: string, valor: number, modelo: string) => ({
  placa, marca: 'VW', modelo, ano_fabricacao: 2022, ano_modelo: 2023, cor: 'BRANCO', km: 38000, chassi: '9BWBH6BF1N4012345',
  cliente_origem: 0, empresa_origem: 6, revenda_origem: 1, avaliacao: 50765, valor_avaliado: valor
})
const LINKAGENS = [
  { status: 'aguardando_aprovacao', placa: 'IVO1E69', valor: 98000, modelo: 'T-CROSS HIGHLINE', loja: 1, nome: 'Carla Souza', cliente: 184220, avisos: [] },
  { status: 'aguardando_aprovacao', placa: 'JDF4G39', valor: 74500, modelo: 'POLO TRACK', loja: 9, nome: 'Diego Martins', cliente: 92011, avisos: ['A avaliação de origem vence em 3 dias.'] },
  { status: 'consultando', placa: 'QHT2A11', valor: null, modelo: 'NIVUS', loja: 2, nome: 'Carla Souza', cliente: 77310, avisos: [] },
  { status: 'linkada', placa: 'PUL3F48', valor: 95400, modelo: 'VIRTUS HIGHLINE', loja: 4, nome: 'Diego Martins', cliente: 60012, avisos: [] },
  { status: 'recusada', placa: 'RBX5D77', valor: 62300, modelo: 'SAVEIRO', loja: 3, nome: 'Carla Souza', cliente: 51022, avisos: [] }
].map((l, i) => ({
  id: 300 + i, cliente: l.cliente, placa: l.placa, loja_id: l.loja, empresa: Number(LOJAS[l.loja - 1].codigo[0]),
  revenda: Number(LOJAS[l.loja - 1].codigo[2]), status: l.status, solicitante: i % 2 ? 'u3' : EU, solicitante_nome: l.nome,
  origem: l.valor ? { ...origem(l.placa, l.valor, l.modelo), cliente_origem: l.cliente } : null, origem_avaliacao: l.valor ? 50765 + i : null, origem_empresa: 6,
  valor_avaliado: l.valor, valor_aprovado: l.status === 'linkada' ? l.valor : null, validade_origem: new Date(agora + (i === 1 ? 3 : 21) * 864e5).toISOString().slice(0, 10),
  avisos: l.avisos, aprovado_por: null, aprovado_em: l.status === 'linkada' ? h(2) : null, decidido_por: null,
  motivo: l.status === 'recusada' ? 'Valor acima da tabela da mesa.' : null, avaliacao_bravos: l.status === 'linkada' ? 61234 : null,
  tentativas: 0, gravado_em: l.status === 'linkada' ? h(2) : null, created_at: h(1 + i * 5), updated_at: h(i),
  loja: LOJAS[l.loja - 1]
}))
const INDICADORES = {
  registradas: 42, canceladas: 3, faturadas: 31, com_nf: 29, valor_faturado: '2875400.00', ticket_medio: '92754.84',
  horas_ate_faturar: '52.4', horas_uteis_ate_faturar: '21.7', pendencias_abertas: 4,
  abertas_por_status: { nova: 5, em_proposta: 3, proposta_emitida: 2, faturada: 1, pendente: 4 },
  por_loja: LOJAS.slice(0, 8).map((l, i) => ({ codigo: l.codigo, nome: l.nome, registradas: 9 - i, faturadas: 7 - Math.min(i, 6), valor_faturado: `${(640000 - i * 70000).toFixed(2)}` })),
  por_mes: ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((mes, i) => ({ mes, faturadas: 18 + i * 3, valor_faturado: `${(1_600_000 + i * 240_000).toFixed(2)}` }))
}
const CONVERSAS = LOJISTAS.slice(0, 3).map((l, i) => ({
  id: `c${i + 1}`, lojista_id: l.id, nome: l.nome_fantasia ?? l.razao_social, whatsapp: '5551999990000', grupo: false,
  nao_lidas: i === 0 ? 2 : 0, ultima_mensagem: ['Bom dia! A NF já saiu?', 'Combinado, obrigado.', 'Pode mandar a procuração.'][i],
  ultima_mensagem_em: h(i + 1), created_at: h(100)
}))

const TABELAS: Record<string, unknown[]> = {
  lojas: LOJAS, perfis: PERFIS, lojistas: LOJISTAS, demandas: DEMANDAS, veiculos: VEICULOS, planilha_vendas: PLANILHA,
  linkagens: LINKAGENS, linkagem_ponte: [{ id: 1, visto_em: h(0.01), oracle_ok: true, versao: '1.0.0', mensagem: null }],
  linkagem_aprovadores: [{ user_id: EU, usuario_bravos: null, created_at: h(10) }, { user_id: 'u5', usuario_bravos: null, created_at: h(10) }],
  whatsapp_conversas: CONVERSAS, whatsapp_status: [{ id: 1, conectado: true, numero: '5551999990000', atualizado_em: h(0.1) }],
  empresas_acordo: [{ id: 1, razao_social: 'Carburgo Veículos Ltda', cnpj: '00000000000100', cidade: 'Novo Hamburgo', procuradores: 'Renato Tavares', created_at: h(9000) }],
  importacoes_estoque: [{ id: 1, arquivo: 'estoque.xlsx', created_at: h(3), autor_id: EU, total_linhas: 212, novos: 4, atualizados: 198, mantidos: 6, sairam: 4, erros: 0, forcado: false, arquivo_modificado_em: h(3) }]
}
const RPC: Record<string, unknown> = {
  papel_atual: papelAtual, eh_aprovador_linkagem: true, indicadores_painel: INDICADORES, lojas_para_cadastro: LOJAS.map(({ codigo, nome }) => ({ codigo, nome })),
  estoque_atualizado_em: h(3), midias_grupo_pendentes: []
}

// ---------- interceptação ----------
const JWT = (() => {
  const b64 = (o: object): string => Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: EU, role: 'authenticated', exp: 4102444800 })}.x`
})()
const SESSAO = {
  access_token: JWT, refresh_token: 'previa', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
  user: { id: EU, aud: 'authenticated', role: 'authenticated', email: 'renato@carburgo.com.br', app_metadata: {}, user_metadata: {}, created_at: h(900) }
}

async function responder(route: Route): Promise<void> {
  const url = new URL(route.request().url())
  const json = (corpo: unknown, status = 200): Promise<void> => {
    const n = Array.isArray(corpo) ? corpo.length : 1
    return route.fulfill({ status, contentType: 'application/json', headers: { 'content-range': `0-${Math.max(n - 1, 0)}/${n}`, 'access-control-allow-origin': '*' }, body: JSON.stringify(corpo) })
  }
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
  if (url.pathname.startsWith('/auth/v1/user')) return json(SESSAO.user)
  if (url.pathname.startsWith('/auth/v1/')) return json(SESSAO)
  const rpc = url.pathname.match(/\/rest\/v1\/rpc\/(\w+)/)
  if (rpc) return json(RPC[rpc[1]] ?? null)
  const tabela = url.pathname.match(/\/rest\/v1\/(\w+)/)?.[1]
  if (tabela) {
    let linhas = TABELAS[tabela] ?? []
    if (tabela === 'linkagem_ponte') linhas = [{ ...(linhas[0] as object), visto_em: new Date().toISOString() }]
    if (!['GET', 'HEAD'].includes(route.request().method())) return json(linhas.slice(0, 1))
    for (const [k, v] of url.searchParams) {
      const eq = v.match(/^eq\.(.*)$/)
      if (eq && !['select', 'order', 'limit', 'offset'].includes(k)) linhas = linhas.filter((r) => String((r as Record<string, unknown>)[k]) === eq[1])
    }
    const umSo = (route.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')
    return json(umSo ? (linhas[0] ?? null) : linhas)
  }
  return json(null)
}

// ---------- telas ----------
const perfilDir = join(tmpdir(), `esteira-previa-${papelAtual}`)
rmSync(perfilDir, { recursive: true, force: true })
const app = await electron.launch({ args: ['.', `--user-data-dir=${perfilDir}`] })
const janela = await app.firstWindow()
await janela.context().route(/supabase\.co/, responder)
await janela.waitForLoadState('domcontentloaded')
const erros: string[] = []
janela.on('pageerror', (e) => erros.push(e.message))

// A chave da sessão é sb-<ref>-auth-token; o ref vem da URL configurada no build.
async function logar(p: Page): Promise<void> {
  const urlSupabase = process.env.VITE_SUPABASE_URL ?? (await import('node:fs')).readFileSync('.env', 'utf8').match(/VITE_SUPABASE_URL=(\S+)/)?.[1] ?? ''
  const refProjeto = new URL(urlSupabase).hostname.split('.')[0]
  await p.evaluate(([k, v]) => window.esteira.sessao.salvar(k, v), [`sb-${refProjeto}-auth-token`, JSON.stringify(SESSAO)] as const)
  if (process.env.RECOLHIDA) await p.evaluate(() => localStorage.setItem('barra-recolhida', '1'))
}

const telas = (process.env.TELAS ?? '').split(',').filter(Boolean)
const TODAS: [string, string][] = [
  ['entrar', '#/entrar'],
  ['consulta-publica', '#/'],
  ['vendas', '#/app/vendas'],
  ['vendas-nova', '#/app/vendas/nova'],
  ['fila', '#/app/fila'],
  ['fila-detalhe', '#/app/fila/d3'],
  ['documentos', '#/app/documentos'],
  ['estoque', '#/app/estoque'],
  ['planilha', '#/app/planilha'],
  ['painel', '#/app/painel'],
  ['fipe', '#/app/fipe'],
  ['lojistas', '#/app/lojistas'],
  ['lojas', '#/app/lojas'],
  ['whatsapp', '#/app/whatsapp'],
  ['usuarios', '#/app/usuarios'],
  ['configuracoes', '#/app/configuracoes'],
  ['linkagem', '#/app/linkagem'],
  ['mesa', '#/app/mesa']
]
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))

// "Entrar" primeiro, sem sessão; depois loga e percorre o resto.
for (const [nome, rota] of TODAS.filter(([n]) => !telas.length || telas.includes(n))) {
  if (nome !== 'entrar' && nome !== 'consulta-publica') await logar(janela)
  await janela.evaluate((r) => (location.hash = r), rota)
  await janela.reload()
  await janela.waitForTimeout(2600) // abertura (1,8 s) + dados
  if (process.env.CLICAR) {
    await janela.getByText(process.env.CLICAR).first().click()
    await janela.waitForTimeout(800)
  }
  await janela.screenshot({ path: join(saida, `${papelAtual}-${nome}.png`) })
}

console.log(erros.length ? `Erros na página:\n${[...new Set(erros)].join('\n')}` : 'Sem erros na página.')
await app.close()
