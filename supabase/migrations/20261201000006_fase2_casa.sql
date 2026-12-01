-- FamiliaApp - Fase 2: banco acordado, contas da casa divididas, contas a vencer, gastos fixos,
-- metas de economia e lembrete mensal da cópia de segurança.

-- ---------- Banco acordado ----------
-- o GitHub Actions chama a cada 3 dias com a chave pública; não lê nenhum dado
create or replace function public.ping() returns timestamptz
language sql stable set search_path = '' as $$ select now(); $$;

-- ---------- Divisão da casa ----------
-- parte de cada pessoa nas contas da casa (em %). Quem não tem linha (ou tem 0) não divide.
create table public.house_split (
  member_id uuid primary key references public.members(id) on delete cascade,
  pct numeric(5,2) not null check (pct >= 0 and pct <= 100)
);
alter table public.house_split enable row level security;

-- gasto "da casa" entra na divisão; quem lançou é quem pagou
alter table public.expenses add column shared boolean not null default false;
alter table public.expenses drop constraint if exists expenses_source_check;
alter table public.expenses add constraint expenses_source_check
  check (source in ('manual','qr','fixo','compras','conta'));
create index on public.expenses (spent_on) where shared;

-- acerto: alguém pagou a outra pessoa para zerar o saldo
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  from_member uuid not null references public.members(id) on delete cascade,
  to_member uuid not null references public.members(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  check (from_member <> to_member)
);
alter table public.settlements enable row level security;

-- ---------- Gastos fixos ----------
create table public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 80),
  amount numeric(12,2) not null check (amount > 0),
  day int not null check (day between 1 and 31),
  category_id uuid references public.categories(id) on delete set null,
  member_id uuid references public.members(id) on delete set null,  -- quem costuma pagar (recebe o aviso)
  active boolean not null default true,
  last_month text,  -- 'AAAA-MM' do último lançamento
  created_at timestamptz not null default now()
);
alter table public.fixed_expenses enable row level security;

-- ---------- Contas a vencer ----------
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 80),
  amount numeric(12,2) not null check (amount > 0),
  due_on date not null,
  category_id uuid references public.categories(id) on delete set null,
  fixed_id uuid references public.fixed_expenses(id) on delete set null,
  created_by uuid references public.members(id) on delete set null,
  paid_by uuid references public.members(id) on delete set null,
  paid_at timestamptz,
  expense_id uuid references public.expenses(id) on delete set null,
  reminded boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.bills (due_on) where paid_at is null;
alter table public.bills enable row level security;

-- pagar: vira gasto da casa (entra na divisão) em uma só operação
create or replace function public.pay_bill(bill uuid, payer uuid, amount numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare b bills; e uuid;
begin
  if not is_family() then raise exception 'sem acesso'; end if;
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

-- ---------- Metas de economia ----------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  target numeric(12,2) not null check (target > 0),
  emoji text not null default '🎯',
  created_by uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.goals enable row level security;

create table public.goal_deposits (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  amount numeric(12,2) not null check (amount <> 0),  -- negativo = retirada
  created_at timestamptz not null default now()
);
create index on public.goal_deposits (goal_id);
alter table public.goal_deposits enable row level security;

-- ---------- RLS: só aparelhos da família ----------
do $$
declare t text;
begin
  foreach t in array array['house_split','settlements','fixed_expenses','bills','goals','goal_deposits']
  loop
    execute format('create policy "familia" on public.%I for all to authenticated using (public.is_family()) with check (public.is_family())', t);
  end loop;
end $$;

alter publication supabase_realtime add table public.house_split, public.settlements, public.fixed_expenses,
  public.bills, public.goals, public.goal_deposits;

-- ---------- Rotina diária (7h de Brasília) ----------
-- 1) lança os gastos fixos do dia como "conta a confirmar"; 2) avisa contas que vencem em 2 dias
create or replace function public.daily_house() returns void
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  ym text := to_char(today, 'YYYY-MM');
  last_day int := extract(day from (date_trunc('month', today) + interval '1 month - 1 day'))::int;
  f record; b record;
begin
  for f in
    update fixed_expenses set last_month = ym
    where active and coalesce(last_month, '') <> ym and least(day, last_day) <= extract(day from today)
    returning *
  loop
    -- já sai com aviso próprio; não repete o "vence hoje"
    insert into bills (title, amount, due_on, category_id, fixed_id, created_by, reminded)
    values (f.title, f.amount, date_trunc('month', today)::date + least(f.day, last_day) - 1, f.category_id, f.id, f.member_id, true);
    perform notify_send(jsonb_build_object('table', 'house', 'op', 'CUSTOM', 'record', jsonb_build_object(
      'to', case when f.member_id is null then null else jsonb_build_array(f.member_id) end,
      'title', 'Gasto fixo lançado',
      'body', f.title || ' · R$ ' || replace(to_char(f.amount, 'FM9999990.00'), '.', ',') || '. Confirme quando pagar.',
      'tag', 'fixo-' || f.id)));
  end loop;

  for b in
    update bills set reminded = true
    where paid_at is null and not reminded and due_on <= today + 2 and due_on >= today
    returning *
  loop
    perform notify_send(jsonb_build_object('table', 'house', 'op', 'CUSTOM', 'record', jsonb_build_object(
      'to', null,
      'title', case when b.due_on = today then 'Conta vence hoje' else 'Conta vence em ' || (b.due_on - today) || ' dia(s)' end,
      'body', b.title || ' · R$ ' || replace(to_char(b.amount, 'FM9999990.00'), '.', ','),
      'tag', 'conta-' || b.id)));
  end loop;
end $$;

-- dia 1 de cada mês: lembrete da cópia de segurança
create or replace function public.remind_backup() returns void
language sql security definer set search_path = public as $$
  select notify_send(jsonb_build_object('table', 'house', 'op', 'CUSTOM', 'record', jsonb_build_object(
    'to', null, 'title', 'Faça a cópia do mês',
    'body', 'Em Ajustes, toque em "Exportar planilha" e guarde o arquivo no seu celular ou na nuvem.',
    'tag', 'copia')));
$$;

select cron.schedule('casa-diario', '0 10 * * *', 'select public.daily_house()');
select cron.schedule('copia-mensal', '0 13 1 * *', 'select public.remind_backup()');

-- ---------- Permissões ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_family(), public.join_family(text), public.member_has_pin(uuid),
  public.verify_pin(uuid, text), public.set_pin(uuid, text, text), public.start_series(uuid),
  public.touch_device(text), public.list_devices(), public.remove_device(uuid, uuid, text),
  public.vapid_public(), public.pay_bill(uuid, uuid, numeric) to authenticated;
grant execute on function public.ping() to anon, authenticated;
grant execute on function public.push_config_get(), public.push_config_set_vapid(text, text) to service_role;
