-- 1.5.1: fase de conferência dos números. O aviso de prazo nasce como
-- 'confirmar' e só vai para a fila de envio depois que o repasse confirma (ou
-- corrige) o WhatsApp do lojista numa janela da Esteira. Mais pra frente,
-- aviso_precisa_confirmar() passa a devolver false e tudo volta a ser direto.

alter table public.whatsapp_mensagens drop constraint whatsapp_mensagens_status_check;
alter table public.whatsapp_mensagens add constraint whatsapp_mensagens_status_check check (status in (
  'confirmar', 'pendente', 'enviando', 'enviada', 'entregue', 'lida', 'falhou', 'sem_telefone', 'recebida', 'cancelada'
));

create or replace function public.aviso_precisa_confirmar()
returns boolean
language sql
immutable
set search_path = ''
as $$ select true $$;

-- O aviso agora nasce como 'confirmar' (quando há número).
do $$
declare
  v_def text := pg_get_functiondef('public.criar_aviso_prazo(uuid, uuid)'::regprocedure);
  v_novo text;
begin
  v_novo := replace(
    v_def,
    $old$case when v_destino is null then 'sem_telefone' else 'pendente' end,$old$,
    $new$case
      when v_destino is null then 'sem_telefone'
      when public.aviso_precisa_confirmar() then 'confirmar'
      else 'pendente'
    end,$new$
  );
  if v_novo = v_def then
    raise exception 'Não foi possível atualizar criar_aviso_prazo';
  end if;
  execute v_novo;
end;
$$;

-- Repasse confirma (ou corrige) o número e o aviso entra na fila de envio.
-- Número corrigido também atualiza o cadastro do lojista.
create or replace function public.confirmar_aviso(p_mensagem uuid, p_telefone text default null)
returns public.whatsapp_mensagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.whatsapp_mensagens;
  v_numero text;
  v_teste text;
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse confirma os avisos.' using errcode = '42501';
  end if;
  select * into m from public.whatsapp_mensagens where id = p_mensagem for update;
  if not found or m.status <> 'confirmar' then
    raise exception 'Esse aviso não está esperando confirmação.' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_telefone), '') is not null then
    v_numero := public.normalizar_whatsapp(p_telefone);
    if v_numero is null then
      raise exception 'WhatsApp inválido. Use DDD + número, ex.: (51) 98765-4321.' using errcode = '22023';
    end if;
    update public.lojistas set telefone = btrim(p_telefone)
    where id = m.lojista_id and whatsapp is distinct from v_numero;
  else
    select whatsapp into v_numero from public.lojistas where id = m.lojista_id;
  end if;
  -- Modo de teste continua valendo.
  select whatsapp into v_teste from public.contatos_processo where chave = 'teste';
  update public.whatsapp_mensagens
  set status = 'pendente',
      conversa_id = public.whatsapp_conversa_do_numero(coalesce(v_teste, v_numero))
  where id = m.id
  returning * into m;
  return m;
end;
$$;

-- Repasse decide não mandar este aviso.
create or replace function public.cancelar_aviso(p_mensagem uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.papel_atual() is distinct from 'repasse' then
    raise exception 'Apenas o repasse cancela os avisos.' using errcode = '42501';
  end if;
  update public.whatsapp_mensagens set status = 'cancelada', erro = 'Não enviado pelo repasse'
  where id = p_mensagem and status = 'confirmar';
end;
$$;

revoke execute on function public.aviso_precisa_confirmar(), public.confirmar_aviso(uuid, text), public.cancelar_aviso(uuid)
  from public, anon, authenticated;
grant execute on function public.confirmar_aviso(uuid, text), public.cancelar_aviso(uuid) to authenticated;
