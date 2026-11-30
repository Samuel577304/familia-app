-- FamiliaApp - limite de 4 aparelhos + notificações (Web Push)

-- ---------- Aparelhos ----------
alter table public.devices add column last_seen timestamptz not null default now();
alter table public.devices add column label text;

create or replace function public.join_family(code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare ok boolean;
begin
  if auth.uid() is null then return false; end if;
  if (select count(*) from join_attempts where user_id = auth.uid() and at > now() - interval '15 minutes') >= 5
     or (select count(*) from join_attempts where not join_attempts.ok and at > now() - interval '1 hour') >= 30 then
    raise exception 'Muitas tentativas. Espere 15 minutos.';
  end if;
  select family_code_hash = crypt(lower(trim(code)), family_code_hash) into ok from app_secret;
  insert into join_attempts(user_id, ok) values (auth.uid(), coalesce(ok, false));
  if not coalesce(ok, false) then return false; end if;
  if not exists (select 1 from devices where user_id = auth.uid())
     and (select count(*) from devices) >= 4 then
    raise exception 'A família já tem 4 aparelhos conectados. Remova um em Ajustes.';
  end if;
  insert into devices(user_id) values (auth.uid()) on conflict do nothing;
  return true;
end $$;

-- chamado ao abrir o app: marca o último uso e o nome do aparelho
create or replace function public.touch_device(label text) returns void
language sql security definer set search_path = public as $$
  update devices set last_seen = now(), label = coalesce(left(touch_device.label, 40), devices.label)
  where user_id = auth.uid();
$$;

create or replace function public.list_devices()
returns table (id uuid, label text, joined_at timestamptz, last_seen timestamptz, is_me boolean)
language sql stable security definer set search_path = public as $$
  select d.user_id, d.label, d.joined_at, d.last_seen, d.user_id = auth.uid()
  from devices d where is_family() order by d.joined_at;
$$;

-- remover exige o PIN de quem está usando
create or replace function public.remove_device(device uuid, member uuid, pin text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_family() then return false; end if;
  if not exists (select 1 from members m where m.id = member and m.pin_hash is not null
                 and m.pin_hash = crypt(pin, m.pin_hash)) then
    return false;
  end if;
  delete from devices where user_id = device;
  return true;
end $$;

-- ---------- Notificações ----------
-- chaves VAPID e segredo do gatilho: só no servidor (sem policies, sem grants)
create table public.push_config (
  id boolean primary key default true check (id),
  notify_secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  vapid_public text,
  vapid_private text
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
insert into public.push_config default values;

-- a Edge Function (service role) lê e grava a configuração
create or replace function public.push_config_get() returns public.push_config
language sql stable security definer set search_path = public as $$ select * from push_config; $$;
create or replace function public.push_config_set_vapid(pub text, priv text) returns void
language sql security definer set search_path = public as $$
  update push_config set vapid_public = pub, vapid_private = priv where vapid_public is null;
$$;
-- o app lê só a chave pública
create or replace function public.vapid_public() returns text
language sql stable security definer set search_path = public as $$
  select vapid_public from push_config where is_family();
$$;

-- assinatura de push pertence ao aparelho; some quando o aparelho é removido
alter table public.push_subscriptions add column device_id uuid references public.devices(user_id) on delete cascade;

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_send(payload jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://ljtmfzkpdznfifnfmkjk.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-notify-secret', (select notify_secret from push_config)),
    body := payload);
end $$;

create or replace function public.notify_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if TG_TABLE_NAME = 'tasks' and TG_OP = 'UPDATE' then
    if not (old.status = 'pendente' and new.status = 'feita') then return new; end if;
  end if;
  perform notify_send(jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP, 'record', to_jsonb(new)));
  return new;
end $$;

create trigger notify_tasks after insert or update of status on public.tasks
  for each row execute function public.notify_trigger();
create trigger notify_posts after insert on public.posts
  for each row execute function public.notify_trigger();
create trigger notify_shopping after insert on public.shopping_items
  for each row execute function public.notify_trigger();

-- lembrete: faltam 2 h para vencer
create or replace function public.remind_tasks() returns void
language plpgsql security definer set search_path = public as $$
declare t record;
begin
  for t in
    update tasks set reminded = true
    where status = 'pendente' and not reminded and due_at > now() and due_at <= now() + interval '2 hours'
    returning *
  loop
    perform notify_send(jsonb_build_object('table', 'tasks', 'op', 'REMINDER', 'record', to_jsonb(t)));
  end loop;
end $$;
select cron.schedule('lembrete', '*/5 * * * *', 'select public.remind_tasks()');

-- permissões: o app chama só estas; o resto é interno
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_family(), public.join_family(text), public.member_has_pin(uuid),
  public.verify_pin(uuid, text), public.set_pin(uuid, text, text), public.start_series(uuid),
  public.touch_device(text), public.list_devices(), public.remove_device(uuid, uuid, text),
  public.vapid_public() to authenticated;
grant execute on function public.push_config_get(), public.push_config_set_vapid(text, text) to service_role;
