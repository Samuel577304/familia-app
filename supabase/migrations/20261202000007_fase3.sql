-- FamiliaApp - Fase 3: agenda, alertas, assinaturas, foto da tarefa, resumo de domingo, lembrete gentil, banco acordado
-- Horários: Brasília = UTC-3 (sem horário de verão).

-- valor em reais: 1234.5 -> "R$ 1.234,50"
create or replace function public.brl(v numeric) returns text
language sql immutable set search_path = public as $$
  select 'R$ ' || translate(to_char(coalesce(v, 0), 'FM999,999,990.00'), ',.', '.,');
$$;

-- ---------- Agenda ----------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 120),
  kind text not null check (kind in ('aniversario','compromisso')),
  on_date date not null,                 -- aniversário: vale o dia e o mês (o ano, se real, dá a idade)
  at_time time,                          -- compromisso com hora (opcional)
  member_id uuid references public.members(id) on delete set null,   -- de quem é
  created_by uuid references public.members(id) on delete set null,
  notified_on date,                      -- último dia em que saiu o aviso "é hoje"
  reminded_hour boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.events (on_date);
alter table public.events enable row level security;

-- mudou a data ou a hora: os avisos voltam a valer
create or replace function public.events_reset() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.on_date is distinct from old.on_date or new.at_time is distinct from old.at_time then
    new.notified_on := null; new.reminded_hour := false;
  end if;
  return new;
end $$;
create trigger events_reset before update on public.events for each row execute function public.events_reset();

-- ---------- Assinaturas esquecidas: resposta da família ----------
create table public.subscription_answers (
  key text primary key,                  -- descrição normalizada do gasto
  answer text not null check (answer in ('sim','nao')),
  answered_by uuid references public.members(id) on delete set null,
  answered_at timestamptz not null default now()
);
alter table public.subscription_answers enable row level security;

-- ---------- Avisos já enviados (só o servidor usa) ----------
create table public.alerts_sent (
  key text primary key,
  sent_at timestamptz not null default now()
);
alter table public.alerts_sent enable row level security;
revoke all on public.alerts_sent from anon, authenticated;

-- ---------- RLS ----------
do $$
declare t text;
begin
  foreach t in array array['events','subscription_answers']
  loop
    execute format('create policy "familia" on public.%I for all to authenticated using (public.is_family()) with check (public.is_family())', t);
  end loop;
end $$;
alter publication supabase_realtime add table public.events, public.subscription_answers;

-- ---------- Foto da tarefa (bucket privado) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('task-photos', 'task-photos', false, 400000, array['image/jpeg'])
on conflict (id) do nothing;
create policy "familia ve fotos" on storage.objects for select to authenticated
  using (bucket_id = 'task-photos' and public.is_family());
create policy "familia envia fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'task-photos' and public.is_family());

-- fotos com mais de 30 dias (a Edge Function apaga pelo Storage e limpa tasks.photo_path)
create or replace function public.old_task_photos() returns setof text
language sql stable security definer set search_path = public, storage as $$
  select name from storage.objects where bucket_id = 'task-photos' and created_at < now() - interval '30 days' limit 500;
$$;

-- ---------- Lembretes da agenda (a cada 5 min) ----------
-- "é hoje" às 8h; compromisso com hora: também 1 h antes
create or replace function public.remind_events() returns void
language plpgsql security definer set search_path = public as $$
declare
  local timestamp := now() at time zone 'America/Sao_Paulo';
  today date := local::date;
  leap boolean := extract(day from (date_trunc('year', today) + interval '2 months - 1 day')) = 29;
  e record; who jsonb; hora text;
begin
  if local::time >= time '08:00' then
    for e in
      update events set notified_on = today
      where notified_on is distinct from today
        and ((kind = 'compromisso' and on_date = today)
          or (kind = 'aniversario' and (to_char(on_date, 'MM-DD') = to_char(today, 'MM-DD')
              or (to_char(on_date, 'MM-DD') = '02-29' and not leap and to_char(today, 'MM-DD') = '02-28'))))
      returning *
    loop
      if e.kind = 'aniversario' then
        who := (select coalesce(jsonb_agg(id), '[]') from members where id is distinct from e.member_id);
        perform notify_send(jsonb_build_object('table', 'agenda', 'op', 'CUSTOM', 'record', jsonb_build_object(
          'to', who, 'title', 'Aniversário hoje 🎂', 'body', 'Hoje é aniversário de ' || e.title || '.',
          'tag', 'evento-' || e.id, 'url', 'inicio/agenda')));
      else
        hora := case when e.at_time is null then '' else ' às ' || to_char(e.at_time, 'HH24"h"MI') end;
        hora := replace(hora, 'h00', 'h');
        who := case when e.member_id is null then null
                    else (select jsonb_agg(distinct x) from unnest(array[e.member_id, e.created_by]) x where x is not null) end;
        perform notify_send(jsonb_build_object('table', 'agenda', 'op', 'CUSTOM', 'record', jsonb_build_object(
          'to', who, 'title', 'Hoje', 'body', e.title || hora || '.', 'tag', 'evento-' || e.id, 'url', 'inicio/agenda')));
      end if;
    end loop;
  end if;

  for e in
    update events set reminded_hour = true
    where kind = 'compromisso' and at_time is not null and not reminded_hour
      and (on_date + at_time) > local and (on_date + at_time) <= local + interval '1 hour'
    returning *
  loop
    who := case when e.member_id is null then null
                else (select jsonb_agg(distinct x) from unnest(array[e.member_id, e.created_by]) x where x is not null) end;
    perform notify_send(jsonb_build_object('table', 'agenda', 'op', 'CUSTOM', 'record', jsonb_build_object(
      'to', who, 'title', 'Daqui a 1 hora', 'body', e.title || ' às ' || replace(to_char(e.at_time, 'HH24"h"MI'), 'h00', 'h') || '.',
      'tag', 'evento-' || e.id, 'url', 'inicio/agenda')));
  end loop;
end $$;

-- ---------- Resumo de domingo (19h) ----------
create or replace function public.weekly_summary() returns void
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  since timestamptz := now() - interval '7 days';
  m record; feitas int; nao int; gasto numeric; metas numeric; body text;
begin
  select coalesce(sum(amount), 0) into metas from goal_deposits where created_at >= since;
  for m in select id from members mm where exists (select 1 from push_subscriptions p where p.member_id = mm.id) loop
    select count(*) into feitas from tasks where done_by = m.id and done_at >= since;
    select count(*) into nao from tasks where assignee_id = m.id and status = 'vencida' and due_at >= since;
    select coalesce(sum(amount), 0) into gasto from expenses where member_id = m.id and spent_on > today - 7;
    body := 'Tarefas: ' || feitas || case when feitas = 1 then ' feita' else ' feitas' end
         || ', ' || nao || case when nao = 1 then ' não feita' else ' não feitas' end
         || '. Você gastou ' || brl(gasto) || '.';
    if exists (select 1 from goals) then
      body := body || case when metas > 0 then ' Metas: +' || brl(metas) || ' na semana.' else ' Metas: nada guardado na semana.' end;
    end if;
    perform notify_send(jsonb_build_object('table', 'resumo', 'op', 'CUSTOM', 'record', jsonb_build_object(
      'to', jsonb_build_array(m.id), 'title', 'Resumo da semana', 'body', body, 'tag', 'resumo')));
  end loop;
end $$;

-- ---------- Noite (20h): lembrete gentil + gasto fora do padrão ----------
-- gentil: quem lança gastos (algum nos últimos 60 dias) e está há 2 dias sem lançar
create or replace function public.gentle_nudge() returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  for m in
    select id from members mm
    where exists (select 1 from push_subscriptions p where p.member_id = mm.id)
      and exists (select 1 from expenses e where e.member_id = mm.id and e.created_at > now() - interval '60 days')
      and not exists (select 1 from expenses e where e.member_id = mm.id and e.created_at > now() - interval '2 days')
      and not exists (select 1 from alerts_sent a where a.key = 'gentil:' || mm.id and a.sent_at > now() - interval '47 hours')
  loop
    insert into alerts_sent(key) values ('gentil:' || m.id) on conflict (key) do update set sent_at = now();
    perform notify_send(jsonb_build_object('table', 'gentil', 'op', 'CUSTOM', 'record', jsonb_build_object(
      'to', jsonb_build_array(m.id), 'title', 'Gastou algo hoje?', 'body', 'Toque aqui para lançar em segundos.',
      'tag', 'gentil', 'url', '?abrir=gasto')));
  end loop;
end $$;

-- fora do padrão: categoria na semana (seg-dom) >= 2x a média das 8 semanas anteriores.
-- A média conta só as semanas desde o 1º gasto do app (mínimo 4) e o gasto da semana precisa passar de R$ 50.
-- Contas e gastos fixos ficam de fora. No máximo 1 aviso por categoria por semana.
-- A mesma regra roda no app (lib/insights.ts) para o cartão do Início.
create or replace function public.spending_alerts() returns void
language plpgsql security definer set search_path = public as $$
declare
  w0 date := date_trunc('week', now() at time zone 'America/Sao_Paulo')::date;
  first date := (select min(spent_on) from expenses);
  weeks int := least(8, greatest(0, (w0 - first) / 7));
  r record;
begin
  if first is null or weeks < 4 then return; end if;
  for r in
    with cur as (
      select category_id, sum(amount) s from expenses
      where spent_on >= w0 and source not in ('fixo','conta') and category_id is not null group by 1),
    hist as (
      select category_id, sum(amount) / weeks avg from expenses
      where spent_on >= w0 - 7 * weeks and spent_on < w0 and source not in ('fixo','conta') group by 1)
    select c.category_id, c.s, h.avg, k.name from cur c join hist h using (category_id) join categories k on k.id = c.category_id
    where h.avg > 0 and c.s >= 2 * h.avg and c.s >= 50
  loop
    insert into alerts_sent(key) values ('padrao:' || r.category_id || ':' || w0) on conflict do nothing;
    if found then
      perform notify_send(jsonb_build_object('table', 'padrao', 'op', 'CUSTOM', 'record', jsonb_build_object(
        'to', null, 'title', r.name || ' acima do normal',
        'body', 'Nesta semana: ' || brl(r.s) || '. A média é ' || brl(r.avg) || ' por semana.',
        'tag', 'padrao-' || r.category_id)));
    end if;
  end loop;
end $$;

create or replace function public.evening() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform gentle_nudge();
  perform spending_alerts();
  delete from alerts_sent where sent_at < now() - interval '120 days';
  delete from events where kind = 'compromisso' and on_date < (now() at time zone 'America/Sao_Paulo')::date - 60;
end $$;

-- ---------- Agendamentos ----------
select cron.schedule('agenda', '*/5 * * * *', 'select public.remind_events()');
select cron.schedule('resumo-domingo', '0 22 * * 0', 'select public.weekly_summary()');   -- 19h de Brasília
select cron.schedule('noite', '0 23 * * *', 'select public.evening()');                  -- 20h de Brasília
-- fotos com mais de 30 dias: a Edge Function apaga (o Storage não deixa apagar por SQL)
select cron.schedule('limpa-fotos', '30 6 * * *', $$select public.notify_send('{"op":"CLEANUP"}'::jsonb)$$);
-- banco acordado: uma chamada real de fora para dentro (Edge Function -> API REST do banco), todo dia
select cron.schedule('acordado', '15 12 * * *', $$select public.notify_send('{"op":"INIT"}'::jsonb)$$);

-- ---------- Permissões ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_family(), public.join_family(text), public.member_has_pin(uuid),
  public.verify_pin(uuid, text), public.set_pin(uuid, text, text), public.start_series(uuid),
  public.touch_device(text), public.list_devices(), public.remove_device(uuid, uuid, text),
  public.vapid_public(), public.pay_bill(uuid, uuid, numeric) to authenticated;
grant execute on function public.ping() to anon, authenticated;
grant execute on function public.push_config_get(), public.push_config_set_vapid(text, text),
  public.old_task_photos() to service_role;
