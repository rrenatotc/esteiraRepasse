-- Nota provisória: quem fatura à mão antes do PDF chegar às vezes digita só
-- "." (ou outro texto sem número) na NF. Quando a nota de verdade entra pela
-- _Entrada, ela passa a valer no lugar do provisório, em vez de ser recusada
-- com "já tem a nota .".
do $$
declare
  v_def text := pg_get_functiondef('public.registrar_documento(uuid, text, text, date, text, jsonb)'::regprocedure);
  v_novo text;
begin
  v_novo := replace(
    v_def,
    $old$      if d.numero_nf <> v_numero then
        raise exception 'A demanda % já tem a nota %.', public.codigo_demanda(d.codigo), d.numero_nf
          using errcode = 'P0001';
      end if;$old$,
    $new$      if coalesce(d.numero_nf, '') !~ '[0-9]' then
        update public.demandas
        set numero_nf = v_numero, data_emissao_nf = p_data
        where id = p_demanda;
        d.numero_nf := v_numero;
      elsif d.numero_nf <> v_numero then
        raise exception 'A demanda % já tem a nota %.', public.codigo_demanda(d.codigo), d.numero_nf
          using errcode = 'P0001';
      end if;$new$
  );
  if v_novo = v_def then
    raise exception 'Não foi possível atualizar registrar_documento';
  end if;
  execute v_novo;
end;
$$;
