-- 1.8.0: etapas novas do fluxo da Roberta. Ficam numa migration separada
-- porque o Postgres não deixa usar um valor novo de enum na mesma transação.
alter type public.etapa_documento add value if not exists 'aguardando' before 'entregue';
alter type public.etapa_documento add value if not exists 'finalizado' before 'entregue';
