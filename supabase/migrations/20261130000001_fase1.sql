-- FamiliaApp - Fase 1
-- Acesso: cada aparelho entra com login anônimo do Supabase e vira "da família"
-- ao informar o código da família (join_family). Depois escolhe o perfil + PIN.
-- O PIN é trava de conveniência entre membros; a segurança real é o código da família + RLS.

create extension if not exists pgcrypto with schema extensions;

-- ---------- Acesso ----------
create table public.app_secret (
  id boolean primary key default true check (id),
  family_code_hash text not null
);
alter table public.app_secret enable row level security; -- sem policies: ninguém lê pela API

create table public.devices (
  user_id uuid primary key references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now()
);
alter table public.devices enable row level security;

create table public.join_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
alter table public.join_attempts enable row level security;

create or replace function public.is_family() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.devices where user_id = auth.uid());
$$;

create or replace function public.join_family(code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare ok boolean;
begin
  if auth.uid() is null then return false; end if;
  if (select count(*) from join_attempts where user_id = auth.uid() and at > now() - interval '15 minutes') >= 5 then
    raise exception 'Muitas tentativas. Espere 15 minutos.';
  end if;
  insert into join_attempts(user_id) values (auth.uid());
  select family_code_hash = crypt(lower(trim(code)), family_code_hash) into ok from app_secret;
  if coalesce(ok, false) then
    insert into devices(user_id) values (auth.uid()) on conflict do nothing;
    return true;
  end if;
  return false;
end $$;

-- ---------- Membros ----------
create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null default 'blue',      -- nome de cor do sistema iOS
  emoji text not null default '🙂',
  theme text not null default 'system' check (theme in ('system','light','dark')),
  pin_hash text,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;
-- pin_hash nunca sai pela API
revoke select on public.members from anon, authenticated;
grant select (id, name, color, emoji, theme, sort, created_at) on public.members to authenticated;
grant update (color, emoji, theme) on public.members to authenticated;

create or replace function public.member_has_pin(member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_family() and pin_hash is not null from members where id = member;
$$;

create or replace function public.verify_pin(member uuid, pin text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select is_family() and pin_hash is not null and pin_hash = crypt(pin, pin_hash)
  from members where id = member;
$$;

create or replace function public.set_pin(member uuid, old_pin text, new_pin text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare cur text;
begin
  if not is_family() then return false; end if;
  if new_pin !~ '^\d{4}$' then raise exception 'O PIN precisa ter 4 números.'; end if;
  select pin_hash into cur from members where id = member;
  if cur is not null and (old_pin is null or cur <> crypt(old_pin, cur)) then return false; end if;
  update members set pin_hash = crypt(new_pin, gen_salt('bf')) where id = member;
  return true;
end $$;

-- ---------- Finanças ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  icon text not null,          -- nome do ionicon
  color text not null,         -- nome de cor do sistema iOS
  monthly_limit numeric(12,2), -- limite da família por mês (opcional)
  sort int not null default 0
);
alter table public.categories enable row level security;

create table public.category_rules (      -- "categoria aprendida": palavra -> categoria
  keyword text primary key,
  category_id uuid not null references public.categories(id) on delete cascade
);
alter table public.category_rules enable row level security;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  amount numeric(12,2) not null check (amount > 0),
  category_id uuid references public.categories(id) on delete set null,
  note text,
  spent_on date not null default (now() at time zone 'America/Sao_Paulo')::date,
  source text not null default 'manual' check (source in ('manual','qr','fixo','compras')),
  created_at timestamptz not null default now()
);
create index on public.expenses (spent_on desc);
alter table public.expenses enable row level security;

-- ---------- Tarefas ----------
-- task_series: a "receita" de uma tarefa que se repete e/ou faz rodízio
create table public.task_series (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  notes text,
  kind text not null check (kind in ('diaria','semanal')),
  rotation uuid[] not null,          -- ordem do rodízio (1 pessoa = sem rodízio)
  next_index int not null default 0,
  created_by uuid references public.members(id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.task_series enable row level security;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  notes text,
  kind text not null check (kind in ('diaria','semanal')),
  assignee_id uuid not null references public.members(id),
  created_by uuid references public.members(id),
  series_id uuid references public.task_series(id) on delete set null,
  created_at timestamptz not null default now(),
  due_at timestamptz not null,
  status text not null default 'pendente' check (status in ('pendente','feita','vencida')),
  done_by uuid references public.members(id),
  done_at timestamptz,
  photo_path text,
  reminded boolean not null default false
);
create index on public.tasks (status, due_at);
alter table public.tasks enable row level security;

create or replace function public.task_due(kind text, base timestamptz) returns timestamptz
language sql immutable as $$
  select base + case when kind = 'diaria' then interval '24 hours' else interval '7 days' end;
$$;

-- cria a próxima tarefa da série (quem cria a série chama uma vez; o cron cuida do resto)
create or replace function public.spawn_from_series(s uuid, base timestamptz) returns uuid
language plpgsql security definer set search_path = public as $$
declare r task_series; new_id uuid;
begin
  select * into r from task_series where id = s and active;
  if not found then return null; end if;
  insert into tasks(title, notes, kind, assignee_id, created_by, series_id, created_at, due_at)
  values (r.title, r.notes, r.kind, r.rotation[(r.next_index % array_length(r.rotation,1)) + 1],
          r.created_by, r.id, base, task_due(r.kind, base))
  returning id into new_id;
  update task_series set next_index = next_index + 1 where id = s;
  return new_id;
end $$;

create or replace function public.start_series(s uuid) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not is_family() then raise exception 'sem acesso'; end if;
  return spawn_from_series(s, now());
end $$;

-- roda a cada 5 min: vence tarefas e cria a próxima das séries
create or replace function public.tick_tasks() returns void
language plpgsql security definer set search_path = public as $$
declare t record;
begin
  for t in
    update tasks set status = 'vencida'
    where status = 'pendente' and due_at <= now()
    returning id, series_id, due_at
  loop null; end loop;

  -- toda série ativa cujo último ciclo já terminou ganha a próxima
  for t in
    select s.id, max(k.due_at) as last_due
    from task_series s join tasks k on k.series_id = s.id
    where s.active
    group by s.id
    having max(k.due_at) <= now()
  loop
    perform spawn_from_series(t.id, t.last_due);
  end loop;
end $$;

create or replace view public.task_scores with (security_invoker = true) as
select m.id as member_id,
  count(*) filter (where k.done_by = m.id) as feitas,
  count(*) filter (where k.assignee_id = m.id and k.status = 'vencida') as nao_feitas,
  count(*) filter (where k.done_by = m.id and k.assignee_id <> m.id) as ajudou
from public.members m
left join public.tasks k on (k.done_by = m.id or k.assignee_id = m.id)
  and k.created_at >= date_trunc('week', now() at time zone 'America/Sao_Paulo')
group by m.id;

-- ---------- Casa ----------
create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  qty text,
  added_by uuid references public.members(id),
  created_at timestamptz not null default now(),
  bought_by uuid references public.members(id),
  bought_at timestamptz,
  expense_id uuid references public.expenses(id) on delete set null
);
alter table public.shopping_items enable row level security;

create table public.posts (                 -- mural de recados
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.posts enable row level security;

create table public.push_subscriptions (
  endpoint text primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;

-- ---------- RLS: só aparelhos da família ----------
do $$
declare t text;
begin
  foreach t in array array['members','categories','category_rules','expenses','task_series',
                           'tasks','shopping_items','posts','push_subscriptions']
  loop
    execute format('create policy "familia" on public.%I for all to authenticated using (public.is_family()) with check (public.is_family())', t);
  end loop;
end $$;
create policy "proprio aparelho" on public.devices for select to authenticated using (user_id = auth.uid());

-- ---------- Tempo real ----------
alter publication supabase_realtime add table public.expenses, public.tasks, public.shopping_items, public.posts, public.members;

-- ---------- Dados iniciais ----------
-- membros: ficam em supabase/seed.local.sql (não versionado)

insert into public.categories (name, icon, color, sort) values
  ('Mercado','cart','green',1), ('Alimentação','fast-food','orange',2), ('Transporte','car','blue',3),
  ('Casa','home','brown',4), ('Saúde','medkit','red',5), ('Lazer','game-controller','purple',6),
  ('Educação','school','indigo',7), ('Roupas','shirt','pink',8), ('Assinaturas','repeat','teal',9),
  ('Outros','ellipsis-horizontal','gray',10);

insert into public.category_rules (keyword, category_id)
select k, c.id from (values
  ('mercado','Mercado'),('supermercado','Mercado'),('padaria','Alimentação'),('ifood','Alimentação'),
  ('lanche','Alimentação'),('pizza','Alimentação'),('uber','Transporte'),('gasolina','Transporte'),
  ('combustivel','Transporte'),('onibus','Transporte'),('farmacia','Saúde'),('remedio','Saúde'),
  ('cinema','Lazer'),('netflix','Assinaturas'),('spotify','Assinaturas'),('luz','Casa'),
  ('agua','Casa'),('internet','Casa'),('aluguel','Casa'),('escola','Educação')
) as v(k, cat) join public.categories c on c.name = v.cat;
