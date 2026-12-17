// Changelog curto mostrado no app depois de uma atualização (seção 9.1).
// Ao publicar uma versão nova, acrescente a entrada no topo.

export interface Novidade {
  versao: string
  data: string
  itens: string[]
}

export const NOVIDADES: Novidade[] = [
  {
    versao: '2.0.5',
    data: '2026-12-17',
    itens: [
      'Linkagem consulta a placa direto no Bravos, sem esperar a ponte. Cole a senha do Bravos uma vez em Ajustes → Bravos.',
      'O selo no topo da Linkagem mostra se este PC está conectado ao Bravos.'
    ]
  },
  {
    versao: '1.9.0',
    data: '2026-12-12',
    itens: [
      'PDF na pasta da rede: se a placa bate com uma venda, vai sempre para a pasta do carro, mesmo com comprador diferente ou carro já entregue.',
      'Nota de verdade entra no lugar da NF "." de quem faturou à mão, e preenche chassi e renavam para o requerimento e o acordo.',
      'O PC da Roberta também processa a pasta e vê o Revisar. O Revisar tenta tudo de novo a cada 5 minutos e mostra o motivo atual.',
      'Quando a Roberta dá OK (Finalizados), o repasse recebe o aviso "Documento pronto: pode avisar o lojista", e a Fila mostra "✓ pronto".',
      'Observação da Roberta (travou na vistoria, faltou algo...) avisa o repasse na hora e aparece na Fila, no detalhe da venda e no Consultar placa.',
      'Faturar à mão exige o número da nota (não aceita mais só ".").',
      'Busca em Documentos acha a placa com traço, espaço ou no formato Mercosul.'
    ]
  },
  {
    versao: '1.8.0',
    data: '2026-12-10',
    itens: [
      'Documentos em três abas: A preparar, Aguardando despachante/cartório e Finalizados.',
      'O botão muda conforme o carro: "Encaminhado ao despachante" ou "Acordo encaminhado ao cartório"; depois "ATPV-e emitida" ou "DUT físico pronto".',
      'Gerar o requerimento ou o acordo já define o tipo do carro. A ATPV-e que chega pela pasta ou pelo grupo leva o carro sozinha para Finalizados.',
      'Observação em cada carro, que aparece também no Consultar por placa.',
      'Consultar mostra o comprador (lojista) da placa para quem está logado.',
      'A venda faturada é concluída em Documentos, na aba Finalizados (individual ou "Concluir todos").'
    ]
  },
  {
    versao: '1.7.2',
    data: '2026-11-18',
    itens: [
      'Requerimento da ATPV-e sai no arquivo original do repasse: mesma fonte, negrito e espaçamento; só os dados mudam.'
    ]
  },
  {
    versao: '1.7.1',
    data: '2026-11-18',
    itens: [
      'Estoque: a exportação do Bravos é lida tanto na pasta rel quanto em C:\\BravosClient, onde o Bravos passou a salvar.'
    ]
  },
  {
    versao: '1.7.0',
    data: '2026-11-18',
    itens: [
      'Requerimento da ATPV-e de volta, no modelo do repasse: botão "Requerimento" em cada carro da aba Documentos, liberado quando a nota fiscal chega.',
      'Quem requer (nome e CPF/CNPJ) é lido da procuração do cliente na pasta de procurações; adquirente e endereço vêm da nota fiscal.',
      'Todos os campos podem ser corrigidos antes de gerar o Word, e o texto inteiro pode ser editado à mão.'
    ]
  },
  {
    versao: '1.6.1',
    data: '2026-11-17',
    itens: [
      'PDF repetido de um documento já arquivado não vai mais para revisão: substitui o arquivo na pasta do carro.',
      'PDF que chegou antes de a venda ser lançada (ou de avançar) é tentado de novo sozinho a cada 5 minutos.',
      'Arquivo preso por um instante na rede é tentado de novo em vez de ir para revisão.'
    ]
  },
  {
    versao: '1.6.0',
    data: '2026-11-16',
    itens: [
      'Novo acesso "Documentos" (Roberta): abas Documentos, Planilha, Lojistas, Painel e Consultar.',
      'Aba Documentos refeita: uma linha por carro, filtros por etapa, loja e busca, e prazo em cores (vermelho atrasado, amarelo vence amanhã, verde no prazo).',
      'Fluxo único: A preparar → Com o lojista → Assinado → Diretoria/cartório → Entregue. Saiu a escolha entre digital e DUT verde, e saiu o requerimento.',
      'Gerar acordo é opcional, direto da linha do carro.'
    ]
  },
  {
    versao: '1.5.4',
    data: '2026-11-13',
    itens: [
      'O estoque fica sempre com a exportação mais nova do Bravos: arquivos antigos da pasta rel não sobrescrevem mais o estoque do dia.'
    ]
  },
  {
    versao: '1.5.3',
    data: '2026-11-11',
    itens: [
      'A pasta _Entrada volta a ser observada sozinha depois que o PC dorme ou a rede cai, e os PDFs que ficaram parados nela são lidos.',
      'O prazo de liberação agora é de 6 dias úteis: sábado e domingo não contam.'
    ]
  },
  {
    versao: '1.5.2',
    data: '2026-11-11',
    itens: [
      'Janela para confirmar o WhatsApp do lojista antes de cada aviso de prazo (corrigir o número já atualiza o cadastro).',
      'Texto do aviso revisado: prazo de até 6 dias, valor negociado e documentos conforme CPF ou CNPJ.',
      'A proposta no modelo da Eiffel ("NR. 008406") passa a ser lida sozinha.',
      'Procuração do cliente: a busca na rede só considera arquivos de procuração (autorização, ATPV e outros ficam de fora).'
    ]
  },
  {
    versao: '1.5.1',
    data: '2026-11-11',
    itens: [
      'Novo aviso de prazo: o lojista recebe o início dos 6 dias, o valor negociado e os documentos que precisa mandar (CPF: CNH e comprovante de residência; CNPJ: contrato social e CNH).',
      'Botão Reconectar WhatsApp na tela WhatsApp; no PC do servidor, a reconexão também acontece sozinha quando o PC acorda.',
      'Modo de teste: com um número em Ajustes → Contatos do processo, os avisos vão para ele em vez do lojista.',
      'Planilha: o total da coluna G (valor vendido) passa a somar todas as vendas; antes deixava as 9 primeiras de fora.',
      'Tela WhatsApp: botão Apagar e bloquear, para tirar uma conversa da Esteira e não mostrar mais mensagens daquele número.',
      'A proposta no modelo da Eiffel ("NR. 008406") agora é lida e arquivada sozinha.',
      'Antes de cada aviso de prazo sair, uma janela no canto da tela pede para confirmar (ou corrigir) o WhatsApp do lojista.'
    ]
  },
  {
    versao: '1.5.0',
    data: '2026-11-11',
    itens: [
      'O grupo Tarefas do WhatsApp aparece na tela WhatsApp, com o nome de quem mandou cada mensagem.',
      'PDF de ATPV mandado no grupo vai sozinho para a pasta do carro e o processo avança para "ATPV emitida".',
      'Se o sistema não reconhecer o PDF, ele fica em Documentos → Para revisar, com o motivo.'
    ]
  },
  {
    versao: '1.4.1',
    data: '2026-11-10',
    itens: [
      'Corrigido: sair de uma conversa na tela WhatsApp derrubava a Esteira.',
      'Se uma tela der erro, aparece um aviso com o botão Recarregar em vez de fechar tudo.'
    ]
  },
  {
    versao: '1.4.0',
    data: '2026-11-10',
    itens: [
      'Pasta do carro: salve o PDF da proposta ou da nota em _Entrada e a Esteira arquiva na pasta do carro e muda o status sozinha.',
      'Acordo (DUT verde) e requerimento da ATPV saem preenchidos com os dados da nota; confira, corrija e gere o Word.',
      'Nova aba Documentos: o processo depois da nota (despachante, lojista, diretoria, cartório) com um clique por etapa.',
      'Lote de procurações para o despachante pelo WhatsApp, e a Fila mostra com quem está cada processo.',
      'Ao registrar a proposta, o lojista recebe sozinho um WhatsApp avisando que o veículo libera em 6 dias.',
      'Fila, detalhe e Minhas vendas mostram a data de liberação ("libera em 3 dias", "liberado").',
      'Nova tela WhatsApp (repasse e gestor): converse com os lojistas sem sair da Esteira.',
      'O WhatsApp do lojista passa a ser obrigatório na venda; em Lojistas, filtre os que estão sem número.'
    ]
  },
  {
    versao: '1.3.0',
    data: '2026-11-06',
    itens: [
      'Ao registrar a venda, a FIPE do carro é buscada sozinha e já preenche o campo, com o valor do mês anterior ao lado.',
      'Nova tela FIPE: consulte qualquer carro, em qualquer mês, pela placa ou escolhendo marca, modelo e ano, e compare com o mês anterior.',
      'No passo do lojista, digite o nome para escolher um lojista já cadastrado.'
    ]
  },
  {
    versao: '1.2.0',
    data: '2026-11-06',
    itens: [
      'O Painel agora conta as vendas pela data da venda, igual à aba Planilha.',
      'A coluna Anunciante da Planilha volta a vir preenchida com a loja da proposta.',
      'Tipo de venda ganhou as opções FUNCIONÁRIO e COTAÇÃO.'
    ]
  },
  {
    versao: '1.1.0',
    data: '2026-10-28',
    itens: [
      'Nova aba Planilha: as vendas do mês entram sozinhas na planilha, com as mesmas colunas e totais.',
      'Ao registrar a venda, preencha FIPE, valor de compra, classificação, tipo de venda e repassador.',
      'Na Planilha dá para editar ou excluir as suas vendas e exportar o arquivo do mês para o Excel.'
    ]
  },
  {
    versao: '1.0.1',
    data: '2026-10-22',
    itens: ['Vendedores agora também veem o Painel, o Estoque e as Lojas (só para consulta).']
  },
  {
    versao: '1.0.0',
    data: '2026-10-22',
    itens: [
      'Primeira versão: registro de venda, fila do repasse, estoque do Bravos, consulta por placa e painel.',
      'Atualização automática: novas versões chegam sozinhas, basta reiniciar quando o app avisar.'
    ]
  }
]

function partes(v: string): number[] {
  return v.split('.').map((n) => Number.parseInt(n, 10) || 0)
}

export function compararVersoes(a: string, b: string): number {
  const [pa, pb] = [partes(a), partes(b)]
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  return 0
}

/** Entradas posteriores a `anterior` até `atual` (inclusive), da mais nova para a mais antiga. */
export function novidadesDesde(
  anterior: string,
  atual: string,
  lista: Novidade[] = NOVIDADES
): Novidade[] {
  return lista.filter(
    (n) => compararVersoes(n.versao, anterior) > 0 && compararVersoes(n.versao, atual) <= 0
  )
}
