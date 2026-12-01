-- FamiliaApp - Agenda no calendário do celular (assinatura .ics)
-- Cada pessoa tem o seu link secreto. No banco fica só o hash (SHA-256) do token; o token aparece uma vez no app.
-- A Edge Function `calendario` (sem JWT) recebe ?t=<token>, calcula o hash e procura aqui.

create table if not exists public.calendar_tokens (
  member_id uuid primary key references public.members(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.calendar_tokens enable row level security; -- sem políticas: só a função abaixo e o servidor usam
revoke all on public.calendar_tokens from anon, authenticated;

-- gera (ou troca) o link de uma pessoa: 32 bytes aleatórios em base64url; o anterior deixa de valer
create or replace function public.calendar_new_token(member uuid)
returns text language plpgsql volatile security definer set search_path = public, extensions as $$
declare tok text;
begin
  if not is_family() then raise exception 'sem acesso'; end if;
  if not exists (select 1 from members where id = member) then raise exception 'pessoa inválida'; end if;
  tok := rtrim(translate(encode(gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  insert into calendar_tokens (member_id, token_hash) values (member, encode(digest(tok, 'sha256'), 'hex'))
  on conflict (member_id) do update set token_hash = excluded.token_hash, created_at = now();
  return tok;
end $$;
revoke all on function public.calendar_new_token(uuid) from public, anon;
grant execute on function public.calendar_new_token(uuid) to authenticated;
