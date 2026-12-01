-- FamiliaApp - revisão de segurança (03/12/2026)
-- 1) PIN com limite de tentativas (por pessoa + aparelho e por pessoa no total)
-- 2) permissões mínimas: o papel "anon" não usa nenhuma tabela; "authenticated" sem TRUNCATE/TRIGGER/REFERENCES
-- 3) limites de tamanho e de valor nos textos e números

-- 1) PIN ----------------------------------------------------------------------------------------
create table if not exists public.pin_attempts (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  user_id uuid not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index if not exists pin_attempts_member_at on public.pin_attempts (member_id, at desc);
alter table public.pin_attempts enable row level security; -- sem políticas: só as funções abaixo usam

-- confere o PIN contando tentativas: 5 erros seguidos neste aparelho ou 10 erros no total (15 min) = espera de 15 min.
-- Um acerto zera a contagem daquele aparelho (conta pela ordem das tentativas, não pelo horário).
create or replace function public.pin_check(member uuid, pin text)
returns boolean language plpgsql volatile security definer set search_path = public, extensions as $$
declare h text; good boolean; last_ok bigint;
begin
  if not is_family() then return false; end if;
  select max(id) into last_ok from pin_attempts a where a.member_id = member and a.user_id = auth.uid() and a.ok;
  if (select count(*) from pin_attempts a where a.member_id = member and a.user_id = auth.uid() and not a.ok
        and a.id > coalesce(last_ok, 0) and a.at > now() - interval '15 minutes') >= 5
     or (select count(*) from pin_attempts a where a.member_id = member and not a.ok
        and a.at > now() - interval '15 minutes') >= 10 then
    raise exception 'Muitas tentativas erradas. Espere 15 minutos.';
  end if;
  select pin_hash into h from members where id = member;
  good := h is not null and coalesce(pin, '') ~ '^\d{4}$' and h = crypt(pin, h);
  insert into pin_attempts (member_id, user_id, ok) values (member, auth.uid(), good);
  delete from pin_attempts where at < now() - interval '1 day';
  return good;
end $$;
revoke all on function public.pin_check(uuid, text) from public, anon, authenticated;

create or replace function public.verify_pin(member uuid, pin text)
returns boolean language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  return pin_check(member, pin);
end $$;

create or replace function public.remove_device(device uuid, member uuid, pin text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_family() then return false; end if;
  if not pin_check(member, pin) then return false; end if;
  delete from devices where user_id = device;
  return true;
end $$;

create or replace function public.set_pin(member uuid, old_pin text, new_pin text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare cur text;
begin
  if not is_family() then return false; end if;
  if coalesce(new_pin, '') !~ '^\d{4}$' then raise exception 'O PIN precisa ter 4 números.'; end if;
  select pin_hash into cur from members where id = member;
  if cur is not null and not pin_check(member, old_pin) then return false; end if;
  update members set pin_hash = crypt(new_pin, gen_salt('bf')) where id = member;
  return true;
end $$;

-- quem paga uma conta precisa ser da família
create or replace function public.pay_bill(bill uuid, payer uuid, amount numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare b bills; e uuid;
begin
  if not is_family() then raise exception 'sem acesso'; end if;
  if not exists (select 1 from members where id = payer) then raise exception 'pessoa inválida'; end if;
  select * into b from bills where id = bill for update;
  if b.id is null or b.paid_at is not null then return null; end if;
  insert into expenses (member_id, amount, category_id, note, spent_on, source, shared)
  values (payer, coalesce(pay_bill.amount, b.amount), b.category_id, b.title,
          (now() at time zone 'America/Sao_Paulo')::date, case when b.fixed_id is null then 'conta' else 'fixo' end, true)
  returning id into e;
  update bills set paid_by = payer, paid_at = now(), expense_id = e, amount = coalesce(pay_bill.amount, b.amount)
  where id = bill;
  return e;
end $$;

revoke all on function public.verify_pin(uuid, text), public.remove_device(uuid, uuid, text),
  public.set_pin(uuid, text, text), public.pay_bill(uuid, uuid, numeric) from public, anon;
grant execute on function public.verify_pin(uuid, text), public.remove_device(uuid, uuid, text),
  public.set_pin(uuid, text, text), public.pay_bill(uuid, uuid, numeric) to authenticated;

-- 2) permissões ---------------------------------------------------------------------------------
-- O login anônimo do Supabase usa o papel "authenticated"; "anon" (sem login) não precisa de tabela nenhuma.
revoke all on all tables in schema public from anon;
revoke truncate, trigger, references on all tables in schema public from authenticated;
-- tabelas só do servidor: nenhum acesso pela API
revoke all on public.app_secret, public.push_config, public.join_attempts, public.alerts_sent, public.pin_attempts
  from authenticated;
-- members: o app só muda aparência; o PIN só muda por set_pin. Leitura sem pin_hash (já era assim).
revoke insert, update, delete on public.members from authenticated;
grant update (color, emoji, theme) on public.members to authenticated;
-- tabelas criadas no futuro não ganham acesso automático do anon
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on functions from public, anon;

-- 3) limites de tamanho e de valor --------------------------------------------------------------
alter table public.categories
  add constraint categories_name_len check (length(name) between 1 and 40),
  add constraint categories_icon_len check (icon is null or length(icon) <= 40),
  add constraint categories_color_len check (color is null or length(color) <= 20),
  add constraint categories_limit_max check (monthly_limit is null or monthly_limit between 0 and 1000000);
alter table public.category_rules add constraint category_rules_kw_len check (length(keyword) between 1 and 60);
alter table public.devices add constraint devices_label_len check (label is null or length(label) <= 40);
alter table public.expenses
  add constraint expenses_amount_max check (amount <= 1000000),
  add constraint expenses_note_len check (note is null or length(note) <= 200);
alter table public.bills add constraint bills_amount_max check (amount <= 1000000);
alter table public.fixed_expenses
  add constraint fixed_amount_max check (amount <= 1000000),
  add constraint fixed_last_month_len check (last_month is null or length(last_month) <= 10);
alter table public.goal_deposits add constraint goal_deposits_max check (abs(amount) <= 10000000);
alter table public.goals
  add constraint goals_target_max check (target <= 10000000),
  add constraint goals_emoji_len check (emoji is null or length(emoji) <= 16);
alter table public.members
  add constraint members_name_len check (length(name) between 1 and 40),
  add constraint members_color_len check (color is null or length(color) <= 20),
  add constraint members_emoji_len check (emoji is null or length(emoji) <= 16);
alter table public.push_subscriptions
  add constraint push_endpoint_https check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  add constraint push_keys_len check (length(p256dh) <= 200 and length(auth) <= 100);
alter table public.settlements add constraint settlements_amount_max check (amount <= 1000000);
alter table public.shopping_items
  add constraint shopping_name_len check (length(name) between 1 and 80),
  add constraint shopping_qty_len check (qty is null or length(qty) <= 30);
alter table public.subscription_answers add constraint subscription_key_len check (length(key) <= 200);
alter table public.task_series
  add constraint task_series_title_len check (length(title) between 1 and 120),
  add constraint task_series_notes_len check (notes is null or length(notes) <= 500);
alter table public.tasks
  add constraint tasks_title_len check (length(title) between 1 and 120),
  add constraint tasks_notes_len check (notes is null or length(notes) <= 500),
  add constraint tasks_photo_len check (photo_path is null or length(photo_path) <= 200);

-- desempenho (aviso do Supabase): auth.uid() avaliado uma vez por consulta
alter policy "proprio aparelho" on public.devices using (user_id = (select auth.uid()));
