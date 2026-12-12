import { describe, expect, it } from 'vitest'
import {
  caminhoRelativoValido,
  camposFaltando,
  dataPorExtenso,
  ehProcuracao,
  etapaAnterior,
  lerPdf,
  lerProcuracao,
  lerDocumentoCliente,
  juntarDocumentosCliente,
  variantesPlaca,
  type DocumentoCliente,
  ehAutorizacao,
  preencherRtf,
  nomeArquivoPadrao,
  nomeCitaPlaca,
  nomeSeguro,
  pastaDoCarro,
  preencherModelo,
  acaoPara,
  corDoPrazo,
  proximaEtapa,
  rotuloEtapa,
  sugerirPastasLojista
} from './documentos'

// Texto como o leitor de PDF devolve para uma proposta do Bravos: fora de
// ordem e com o número colado na data. Dados pessoais trocados por fictícios.
const PROPOSTA = `PROPOSTA DE COMPRA DE VEÍCULO
CARBURGO FL SAPIRANGA
PROPOSTA 861609/11/2026 11:47:31EMISSÃO:
IDENTIFICAÇÃO DO PROPONENTE
CLIENTE: FULANO DE TAL CNPJ/CPF: 111.444.777-35 IDENT/INSCRIÇÃO:
RSESTADO:NOVO HAMBURGOCIDADE:RUA DAS FLORES, 199ENDEREÇO:
BAIRRO: CENTRO CEP: 93500000 TELEFONE: 51 99990000
FAX:03/02/1992DATA NASC.:383499CÓDIGO:
4101102129
PÁGINA: 1 1DE
IDENTIFICAÇÃO DO VEÍCULO
MARCA:
MODELO: COR:
HONDA
HONDA CB 300R VERMELHOVEÍCULO: VUSP02625
ANO FAB/MOD: 2013 2013 COMBUSTÍVEL: GASOLINA
/
VENDEDOR: 0002147 REPASSE 2.3
CHASSI:
COD. MODELO:
PLACA:
NOTA ENTRADA:HONDA-018
9C2NC4910DR025101
1 48786
VEICULOS USADOS IUU8F79
PACOTE/CATÁLOGO: SITUAÇÃO: RP REPASSE
EMISSÃO DA PROPOSTA: 09/11/2026
VALORES / CONDIÇÕES DE PAGAMENTO
10.000,00
AUT AUT 3.000,00134 10/11/20261 TED/DOC/DEPOSITO
TOTAL DA NOTA FISCAL: 10.000,00
CEP : 93800-000 - SAPIRANGA - RS, 9 DE NOVEMBRO DE 2026
REPASSE 2.3
CARBURGO VEICULOS LTDA - MATRIZ
CNPJ : 91.667.618/0001-65
INSC.EST. : 0860031101`

const NOTA = `SÉRIE 001
NF-e
Nº 000.111.501DATA DE RECEBIMENTO IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR
RECEBEMOS DE PREMIERE VEICULOS LTDA - CN OS PRODUTOS CONSTANTES DA NOTA FISCAL INDICADA AO LADO
PROTOCOLO DE AUTORIZAÇÃO DE USO
243260465962819 09/11/2026 09:54:39
CHAVE DE ACESSO
4326.1109.1124.1400.0268.5500.1000.1115.0110.0808.1659
IDENTIFICAÇÃO DO EMITENTE
AVE GETULIO VARGAS, 6202
PREMIERE VEICULOS LTDA - CN
DANFE
Documento Auxiliar de
Nota Fiscal Eletrônica
Nº
1 - Saída
000.111.501
INSC.ESTADUAL SUBST.TRIBUTÁRIO CNPJ
09.112.414/0002-68
DESTINATÁRIO / REMETENTE
NOME RAZÃO SOCIAL
LOJA EXEMPLO VEICULOS LTDA
CNPJ/CPF
11.222.333/0001-81
DATA DA EMISSÃO
09/11/2026
ENDEREÇO
AVENIDA DAS ACACIAS 172
BAIRRO/DISTRITO
TAMANDARE
CEP
93.260-454
DATA DA ENTRADA/SAÍDA
09/11/2026
MUNICÍPIO
Esteio
FONE/FAX
51999990000
UF
RS
INSCRIÇÃO ESTADUAL
430151446
FATURA
001 10/11/2026 32.500,00
CÓDIGO ANTT PLACA DO VEÍCULO UF CNPJ/CPF
ENDEREÇO MUNICÍPIO UF INSCRIÇÃO ESTADUAL
DADOS DO PRODUTO / SERVIÇOS
0,00 0,009BGJG7520LB101474 1.625,00 276,25 17,0087032310 020 5102 UN 1 32.500,00 32.500,00VUCN01849
VEICULO SEMI-NOVO
MARCA: GENERAL MOTORS MODELO: CHEV/SPIN 1.8 L MT LS E
FABRIC: NACIONAL COR: BRANCO
COMBUST: ALCOOL/GASOLINA PLACA: QQY5F29
ANO FAB:2019 MOD:2020
COD. RENAVAM: 01193431449
MOTOR: HP:1800
CHASSI: 9BGJG7520LB101474
INFORMAÇÕES COMPLEMENTARES
-Trib Aprox R$ 941,60 Federal e 935,00 Estadual Fonte: IBPT- Contato: 808165-Depto: 20-Vendedor: 2154-REPASSE
4.2--Cond. Pagto: TED/DOC/DEPOSITO -`

describe('lerPdf', () => {
  it('lê a proposta do Bravos, mesmo com o número colado na data', () => {
    expect(lerPdf(PROPOSTA)).toMatchObject({
      tipo: 'proposta',
      semTexto: false,
      placas: ['IUU8F79'],
      chassi: '9C2NC4910DR025101',
      numero: '8616',
      data: '2026-11-09',
      compradorNome: 'FULANO DE TAL',
      compradorDocumento: '111.444.777-35',
      loja: '2.3'
    })
  })

  it('lê o DANFE: número sem zeros, comprador, endereço, renavam e emitente', () => {
    expect(lerPdf(NOTA)).toEqual({
      tipo: 'nota_fiscal',
      semTexto: false,
      placas: ['QQY5F29'],
      chassi: '9BGJG7520LB101474',
      numero: '111501',
      data: '2026-11-09',
      compradorNome: 'LOJA EXEMPLO VEICULOS LTDA',
      compradorDocumento: '11.222.333/0001-81',
      emitenteCnpj: '09.112.414/0002-68',
      emitenteNome: 'PREMIERE VEICULOS LTDA',
      renavam: '01193431449',
      veiculo: 'CHEV/SPIN 1.8 L MT LS E',
      endereco: 'AVENIDA DAS ACACIAS 172',
      bairro: 'TAMANDARE',
      cep: '93260454',
      cidade: 'Esteio',
      uf: 'RS',
      loja: '4.2'
    })
  })

  it('aceita placa antiga e proposta com número separado da data', () => {
    const texto = PROPOSTA.replace('PROPOSTA 861609/11/2026', 'PROPOSTA 12 09/11/2026').replace(
      'IUU8F79',
      'ABC1234'
    )
    expect(lerPdf(texto)).toMatchObject({ numero: '12', placas: ['ABC1234'] })
  })

  it('devolve todas as placas quando há mais de uma', () => {
    expect(lerPdf(PROPOSTA + '\nTROCA: XYZ9A88').placas).toEqual(['IUU8F79', 'XYZ9A88'])
  })

  it('PDF escaneado ou de outro tipo não é classificado', () => {
    expect(lerPdf('  \n ')).toMatchObject({ tipo: null, semTexto: true, placas: [] })
    expect(
      lerPdf('Relatório de estoque de veículos usados do mês de novembro, placa ABC1D23')
    ).toMatchObject({
      tipo: null,
      semTexto: false,
      numero: null,
      placas: ['ABC1D23']
    })
  })

  it('não confunde código de veículo nem trecho de chassi com placa', () => {
    expect(
      lerPdf('PROPOSTA DE COMPRA DE VEÍCULO VUSP02625 9C2NC4910DR025101 código de produto do mês')
        .placas
    ).toEqual([])
  })
})

describe('procuração do cliente', () => {
  it('reconhece procuração e deixa autorização, ATPV e outros de fora', () => {
    expect(ehProcuracao('PROCURAÇÃO IVV7034.pdf')).toBe(true)
    expect(ehProcuracao('proc - IUG6696.pdf')).toBe(true)
    expect(ehProcuracao('procuracao_cliente.jpg')).toBe(true)
    expect(ehProcuracao('AUTORIZAÇÃO IVV7034.pdf')).toBe(false)
    expect(ehProcuracao('ATPV-E IVV7034.pdf')).toBe(false)
    expect(ehProcuracao('CRLV IVV7034.pdf')).toBe(false)
    expect(ehProcuracao('IVV7034.pdf')).toBe(false)
  })
})

describe('proposta da Eiffel', () => {
  it('lê o número em "NR. 008406" e a data da emissão', () => {
    const texto = `CEP:
Caxias do SulRS
54
04.682.292/0001-40
11/11/2026
EIFFEL VEICULOS COM. E IMP. LTDA - CAXIAS Emissão:
PROPOSTA DE COMPRA DE VEÍCULO - NR. 008406
IDENTIFICAÇÃO DO VEÍCULO
Vendedor: 0002624 REPASSE 5.1
CNPJ/CPF:
043.805.660-48
30/11/1999
Chassi:
Placa:
936CLNFNYFB002004
IVV7034`
    expect(lerPdf(texto)).toMatchObject({
      tipo: 'proposta',
      numero: '8406',
      data: '2026-11-11',
      placas: ['IVV7034'],
      loja: '5.1'
    })
  })
})

describe('ATPV', () => {
  it('reconhece a ATPV e não confunde com o requerimento', () => {
    const atpv =
      'AUTORIZAÇÃO PARA TRANSFERÊNCIA DE PROPRIEDADE DE VEÍCULO - ATPV-e\nPLACA: JAX6I28 CHASSI: 93HGH8840MK211338\nRENAVAM: 01193431449\nIDENTIFICAÇÃO DO COMPRADOR\nCPF/CNPJ: 28.669.228/0001-98\nData: 11/10/2026'
    expect(lerPdf(atpv)).toMatchObject({
      tipo: 'atpv',
      placas: ['JAX6I28'],
      chassi: '93HGH8840MK211338',
      compradorDocumento: '28.669.228/0001-98',
      renavam: '01193431449',
      data: '2026-10-11'
    })
    const req =
      'REQUERIMENTO DE PREENCHIMENTO DA ATPV-e\nEu, FULANO requeiro ao DETRAN/RS, placa JAX6I28 chassi 93HGH8840MK211338.'
    expect(lerPdf(req).tipo).toBeNull()
  })
})

describe('pasta do carro', () => {
  it('monta mês, loja e placa com lojista', () => {
    expect(
      pastaDoCarro({
        vendidaEm: '2026-11-09T12:00:00Z',
        lojaCodigo: '2.4',
        lojaNome: 'Gravataí',
        placa: 'abc1d23',
        lojista: 'JL Gomes'
      })
    ).toBe('2026-11/2.4 Gravataí/ABC1D23 - JL Gomes')
  })

  it('limpa o que o Windows não aceita', () => {
    expect(nomeSeguro('A/B: "C" <D>|E?*  .')).toBe('A B C D E')
    expect(nomeSeguro('   ')).toBe('sem nome')
    expect(nomeSeguro('x'.repeat(100)).length).toBe(60)
    expect(
      pastaDoCarro({
        vendidaEm: '2026-01-02',
        lojaCodigo: '5.1',
        lojaNome: 'Eiffel',
        placa: 'AAA1A11',
        lojista: 'S/A Motors.'
      })
    ).toBe('2026-01/5.1 Eiffel/AAA1A11 - S A Motors')
  })

  it('nomes padrão dos arquivos', () => {
    expect(nomeArquivoPadrao('proposta', '8616', '.PDF')).toBe('Proposta 8616.pdf')
    expect(nomeArquivoPadrao('nota_fiscal', '111501', 'pdf')).toBe('Nota fiscal 111501.pdf')
    expect(nomeArquivoPadrao('comprovante', null, 'jpg')).toBe('Comprovante.jpg')
  })

  it('caminho relativo seguro', () => {
    expect(caminhoRelativoValido('2026-11/2.4 Gravataí/ABC1D23 - JL/Proposta 1.pdf')).toBe(true)
    for (const ruim of ['', '../x', 'a/../b', 'C:\\x', '\\\\srv\\x', '/x', 'a//b', './a']) {
      expect(caminhoRelativoValido(ruim), ruim).toBe(false)
    }
  })
})

describe('etapas', () => {
  it('segue a ordem de cada tipo de documento', () => {
    expect(proximaEtapa('digital', 'a_preparar')).toBe('aguardando')
    expect(proximaEtapa(null, 'a_preparar')).toBe('aguardando')
    expect(proximaEtapa('dut_verde', 'aguardando')).toBe('finalizado')
    expect(proximaEtapa(null, 'finalizado')).toBe('entregue')
    expect(proximaEtapa(null, 'entregue')).toBeNull()
    expect(acaoPara('aguardando', 'digital')).toBe('Encaminhado ao despachante')
    expect(acaoPara('aguardando', 'dut_verde')).toBe('Acordo encaminhado ao cartório')
    expect(acaoPara('finalizado', 'digital')).toBe('ATPV-e emitida')
    expect(acaoPara('finalizado', 'dut_verde')).toBe('DUT físico pronto')
    expect(acaoPara('aguardando', null)).toBeNull()
    expect(rotuloEtapa('aguardando', 'dut_verde')).toBe('Aguardando cartório')
  })

  it('cor do prazo: vermelho atrasado, amarelo falta 1 dia, verde no prazo', () => {
    expect(corDoPrazo('com_lojista', 0)).toBe('verde')
    expect(corDoPrazo('com_lojista', 5)).toBe('amarelo')
    expect(corDoPrazo('com_lojista', 6)).toBe('vermelho')
    expect(corDoPrazo('a_preparar', 1)).toBe('verde')
    expect(corDoPrazo('a_preparar', 2)).toBe('amarelo')
    expect(corDoPrazo('assinada', 4)).toBe('vermelho')
    expect(corDoPrazo('aguardando', 8)).toBe('verde')
    expect(corDoPrazo('aguardando', 9)).toBe('amarelo')
    expect(corDoPrazo('aguardando', 10)).toBe('vermelho')
    expect(etapaAnterior(null, 'aguardando')).toBe('a_preparar')
    expect(etapaAnterior(null, 'finalizado')).toBe('aguardando')
    expect(etapaAnterior('digital', 'a_preparar')).toBeNull()
  })
})

describe('modelos', () => {
  it('data por extenso como nos acordos atuais', () => {
    expect(dataPorExtenso('2026-08-04')).toBe('04 de AGOSTO, 2026')
    expect(dataPorExtenso('2026-03-15T10:00:00Z')).toBe('15 de MARÇO, 2026')
  })

  it('preenche os marcadores e deixa visível o que faltou', () => {
    const modelo = 'Veículo {{veiculo}}, placa {{ placa }}, chassi {{chassi}}. {{placa}}'
    const campos = { veiculo: 'VW/SPACEFOX', placa: 'ISG7881', chassi: ' ' }
    expect(preencherModelo(modelo, campos)).toBe(
      'Veículo VW/SPACEFOX, placa ISG7881, chassi ________. ISG7881'
    )
    expect(camposFaltando(modelo, campos)).toEqual(['chassi'])
  })

  it('campo opcional vazio some do texto e não é cobrado', () => {
    const modelo = 'COMPLEMENTO: {{complemento}} BAIRRO: {{bairro}}'
    expect(preencherModelo(modelo, { bairro: 'CENTRO' })).toBe('COMPLEMENTO:  BAIRRO: CENTRO')
    expect(camposFaltando(modelo, {})).toEqual(['bairro'])
  })
})

describe('pastas da rede', () => {
  const pastas = [
    '01 motors',
    '2A COMERCIO',
    '2A MOTORS VEICULOS',
    '360 AUTOMOTIVE',
    'ALIANÇA VEICULOS',
    'JK auto'
  ]

  it('sugere a pasta do lojista pelo nome, ignorando palavras comuns', () => {
    expect(sugerirPastasLojista(['2A COMERCIO VEICULOS LTDA'], pastas)[0]).toBe('2A COMERCIO')
    expect(sugerirPastasLojista(['ALIANCA VEICULOS LTDA'], pastas)).toEqual(['ALIANÇA VEICULOS'])
    expect(sugerirPastasLojista(['Empresa Qualquer Ltda', 'JK'], pastas)).toEqual(['JK auto'])
    expect(sugerirPastasLojista(['ZZZ VEICULOS LTDA'], pastas)).toEqual([])
    expect(sugerirPastasLojista([null, ''], pastas)).toEqual([])
  })

  it('acha a placa no nome do arquivo ou da pasta', () => {
    expect(nomeCitaPlaca('sportage IVW8J53', 'ivw8j53')).toBe(true)
    expect(nomeCitaPlaca('andreia santin - akn1a09.pdf', 'AKN1A09')).toBe(true)
    expect(nomeCitaPlaca('PROCURACAO ABC-1D23.pdf', 'ABC1D23')).toBe(true)
    expect(nomeCitaPlaca('procuracao abc 1234 joao.pdf', 'ABC1234')).toBe(true)
    expect(nomeCitaPlaca('XABC1D23Y.pdf', 'ABC1D23')).toBe(false)
    expect(nomeCitaPlaca('gravatai', 'ABC1D23')).toBe(false)
  })
})

describe('lerProcuracao', () => {
  it('lê nome e CPF com pontuação', () => {
    const t = `PROCURAÇÃO
Por este instrumento particular de mandato, BEATRIZ AGOSTINI,
NACIONALIDADE, ESTADO CIVIL, PROFISSÃO,
Portador(a) da cédula de identidade nº 1059460269 e CPF nº728.229.450-04, residente e domiciliado (a)
na JOAQUIM MANUEL, 33, nomeio e
constituo CARBURGO VEÍCULOS LTDA, CPF 223.963.730-72`
    expect(lerProcuracao(t)).toEqual({ nome: 'BEATRIZ AGOSTINI', documento: '728.229.450-04' })
  })
  it('lê CPF sem pontuação e nome com espaço antes da vírgula', () => {
    const t = `Por este instrumento particular de mandato, CAMILA DE ABREU PORT ,
BRASILEIRO (A) , SOLTEIRA
Portador da cédula de identidade nº 1102518444 e CPF nº 03279908051
residente na RUA X , CANELA , nomeio e constituo CARBURGO`
    expect(lerProcuracao(t)).toEqual({ nome: 'CAMILA DE ABREU PORT', documento: '032.799.080-51' })
  })
  it('null quando não é procuração', () => {
    expect(lerProcuracao('Certificado de Quilometragem Autêntica EU, AURO')).toBeNull()
  })
})

describe('preencherRtf', () => {
  it('troca os campos e escapa acentos e chaves', () => {
    expect(preencherRtf('{\\b [[nome]]} x [[falta]]', { nome: 'JOÃO {A}' })).toBe(
      '{\\b JO\\u195?O \\{A\\}} x '
    )
  })
})

// Documentos do cliente com dados fictícios, no formato que o leitor de PDF devolve.
describe('lerDocumentoCliente', () => {
  it('AFU de pessoa física com "Chassi" sem dois-pontos', () => {
    const t = `Autorização Eu, MARIA DA SILVA TESTE, abaixo assinado, portador(a) do CNPJ/CPF 111.444.777-35, declaro que o veículo Modelo HYUNDAI/HB20 1.6M, Chassi 9BHBG51DADP039008, placa OSZ2D41, de minha propriedade, não contém imposto. Autorizo a CARBURGO VEÍCULOS LTDA a pagar eventuais débitos. GRAVATAÍ, 18 de novembro de 2026`
    expect(lerDocumentoCliente(t)).toMatchObject({
      tipo: 'autorizacao',
      nome: 'MARIA DA SILVA TESTE',
      documento: '111.444.777-35',
      placa: 'OSZ2D41',
      chassi: '9BHBG51DADP039008',
      procuradora: { nome: 'CARBURGO VEÍCULOS LTDA', cnpj: null }
    })
  })
  it('AFU de empresa: CNPJ e razão social', () => {
    const t = `AUTORIZAÇÃO VU Eu, EMPRESA EXEMPLO DE EVENTOS LTDA , abaixo assinado, portador(a) do CNPJ 11.222.333/0001-81 , declaro que o veículo de marca VW modelo AMAROK chassi: WV1DB42H9LA009189 , placa IZX0D55 de minha propriedade. Autorizo a CARBURGO VEICULOS LTDA, a pagar.`
    expect(lerDocumentoCliente(t)).toMatchObject({
      nome: 'EMPRESA EXEMPLO DE EVENTOS LTDA',
      documento: '11.222.333/0001-81',
      chassi: 'WV1DB42H9LA009189'
    })
  })
  it('procuração de empresa e quem recebe a procuração', () => {
    const t = `PROCURAÇÃO Por este instrumento particular de mandato, ALIMENTOS EXEMPLO LTDA, Cadastrado no CNPJ sob nº11.222.333/0001-81, residente e domiciliado (a) na EST X, 459 , nomeio e constituo CARBURGO VEÍCULOS LTDA ou MARCIA, comerciantes, CNPJ 91.667.618/0007- 50 , RG 1, MODELO CHASSI FIAT/MOBI 9BD341A5XJY550819 COR PLACA BRANCO IYL6270 Podendo`
    expect(lerDocumentoCliente(t)).toMatchObject({
      tipo: 'procuracao',
      nome: 'ALIMENTOS EXEMPLO LTDA',
      documento: '11.222.333/0001-81',
      placa: 'IYL6270',
      chassi: '9BD341A5XJY550819',
      procuradora: { nome: 'CARBURGO VEÍCULOS LTDA', cnpj: '91.667.618/0007-50' }
    })
  })
  it('modelo com qualificação em rótulos e CPF com ponto no lugar do traço', () => {
    const t = `PROCURAÇÃO Por este instrumento particular de mandato, JOSE TESTE FORMIGA NACIONALIDADE BRASILEIRO Estado Civil : CASADO Portador da cédula de identidade nº: 7004502881 CPF: 111.444.777.35 residente na RUA X Marca Modelo Chassi Cor Placa HYUNDAI CRETA 9BHGB811BLP179771 PRATA JAE5E64 Canoas, 9 de novembro de 2026 nomeio e constituo WUHU COMERCIO DE VEICULOS LTDA e ou MARCIA, comerciantes CNPJ: 67.577.822/0001-00`
    expect(lerDocumentoCliente(t)).toMatchObject({
      nome: 'JOSE TESTE FORMIGA',
      documento: '111.444.777-35',
      procuradora: { nome: 'WUHU COMERCIO DE VEICULOS LTDA', cnpj: '67.577.822/0001-00' }
    })
  })
  it('CRLV-e: renavam, chassi e dono', () => {
    const t = `CERTIFICADO DE REGISTRO E LICENCIAMENTO DE VEÍCULO - DIGITAL CHASSI 00506292665 OSZ2D41 2026 2013 *** HYUNDAI/HB20 9BHBG51DADP039008 VERMELHA 2 05P NãO APLICAVEL MARIA DA SILVA TESTE 111.444.777-35 CACHOEIRINHA RS`
    expect(lerDocumentoCliente(t)).toMatchObject({
      tipo: 'crlv',
      nome: 'MARIA DA SILVA TESTE',
      documento: '111.444.777-35',
      placa: 'OSZ2D41',
      renavam: '00506292665',
      chassi: '9BHBG51DADP039008'
    })
  })
  it('null para outros documentos', () => {
    expect(
      lerDocumentoCliente('Certificado de Quilometragem Autêntica EU, FULANO, placa X')
    ).toBeNull()
  })
})

describe('juntarDocumentosCliente', () => {
  const doc = (o: Partial<DocumentoCliente>): DocumentoCliente => ({
    tipo: 'procuracao',
    nome: null,
    documento: null,
    placa: null,
    chassi: null,
    renavam: null,
    procuradora: null,
    ...o
  })
  it('junta procuração, CRLV e nota; a emitente da nota é a procuradora', () => {
    const r = juntarDocumentosCliente(
      [
        {
          arquivo: 'crlv.pdf',
          doc: doc({
            tipo: 'crlv',
            nome: 'DONO CRLV',
            documento: '1',
            placa: 'IYT9E08',
            renavam: '0123'
          })
        },
        {
          arquivo: 'proc.pdf',
          doc: doc({
            nome: 'DONO',
            documento: '2',
            placa: 'IYT9408',
            procuradora: { nome: 'X LTDA', cnpj: '9', cidade: null }
          })
        },
        {
          arquivo: 'nota.pdf',
          doc: doc({
            tipo: 'nota_fiscal',
            chassi: 'C',
            procuradora: {
              nome: 'CARBURGO VEICULOS LTDA',
              cnpj: '91.667.618/0005-99',
              cidade: null
            }
          })
        },
        {
          arquivo: 'outro.pdf',
          doc: doc({ nome: 'OUTRO CARRO', documento: '3', placa: 'ABC1D23' })
        }
      ],
      { placa: 'IYT9E08' }
    )
    expect(r).toMatchObject({
      nome: 'DONO',
      documento: '2',
      renavam: '0123',
      chassi: 'C',
      arquivo: 'proc.pdf',
      procuradora: { cnpj: '91.667.618/0005-99' }
    })
    expect(r?.fontes).not.toContain('outro.pdf')
  })
})

describe('placa nos dois formatos', () => {
  it('converte Mercosul e antiga', () => {
    expect(variantesPlaca('IYT9E08')).toEqual(['IYT9E08', 'IYT9408'])
    expect(variantesPlaca('ivg-6173')).toEqual(['IVG6173', 'IVG6B73'])
    expect(nomeCitaPlaca('procuracao IYT9408.pdf', 'IYT9E08')).toBe(true)
  })
  it('reconhece a AFU pelo nome e deixa relatórios de fora', () => {
    expect(ehAutorizacao('AUTORIZACAO_HB20_RAISSA_assinado.pdf')).toBe(true)
    expect(ehAutorizacao('Relatorio - AUTORIZACAO_HB20_assinado.pdf')).toBe(false)
    expect(ehAutorizacao('Validar ITI autorizacao (47).pdf')).toBe(false)
  })
})

describe('nota do Linx com rótulos pontilhados', () => {
  it('lê renavam, chassi, modelo e quem emitiu', () => {
    const t = `DANFE\nCHAVE DE ACESSO\nRECEBEMOS DE CARBURGO VEICULOS LTDA GRV OS PRODUTOS\nIDENTIFICAÇÃO DO EMITENTE\nCNPJ 91.667.618/0007-50\nDESTINATÁRIO / REMETENTE\nVEICULO SEMI NOVO MARCA.............: VOLKSWAGEN DESCRICAO MODELO..: VW / FOX 1.6 GII MOTOR NUMERO......: RENAVAM...........: 01000481821 CHASSI............: 9BWAB45Z4E4062911 PLACA.............: IVG6173`
    expect(lerPdf(t)).toMatchObject({
      tipo: 'nota_fiscal',
      renavam: '01000481821',
      chassi: '9BWAB45Z4E4062911',
      placas: ['IVG6173'],
      veiculo: 'VW / FOX 1.6 GII',
      emitenteCnpj: '91.667.618/0007-50',
      emitenteNome: 'CARBURGO VEICULOS LTDA'
    })
  })
})
