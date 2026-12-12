-- 1.7.0: requerimento da ATPV-e no formato usado pelo repasse.
-- Quem requer vem da procuração do cliente; adquirente e endereço, da nota fiscal.
update public.modelos_documento set
  titulo = 'REQUERIMENTO DE PREENCHIMENTO DA ATPV-E',
  texto =
    E'Eu, {{proprietario}}, CPF/CNPJ: {{proprietario_documento}}, requeiro ao DETRAN/RS, o preenchimento da ATPV-e, relativo ao veículo placa {{placa}} CHASSI {{chassi}}.\n\n'
    || E'PROPRIETÁRIO VENDEDOR\n'
    || E'E-MAIL: {{email_vendedor}}\n\n'
    || E'IDENTIFICAÇÃO DO ADQUIRENTE\n'
    || E'CPF/CNPJ: {{documento}}\n'
    || E'NOME: {{lojista}}\n'
    || E'E-MAIL: {{lojista_email}}\n\n'
    || E'ENDEREÇO DO ADQUIRENTE\n'
    || E'CEP: {{cep}}   MUNICÍPIO: {{cidade}}   UF: {{uf}}\n'
    || E'LOGRADOURO: {{endereco}}\n'
    || E'COMPLEMENTO: {{complemento}}   BAIRRO: {{bairro}}\n\n'
    || E'VALOR: {{valor}}\n\n'
    || E'DECLARO QUE LI, ESTOU DE ACORDO E SOU RESPONSÁVEL PELAS INFORMAÇÕES ACIMA.\n\n'
    || E'DATA: {{data_curta}}\n\n\n'
    || E'ASSINATURA DO VENDEDOR/ REPRESENTANTE LEGAL',
  updated_at = now()
where chave = 'requerimento';
