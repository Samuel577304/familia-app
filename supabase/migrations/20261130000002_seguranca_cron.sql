-- FamiliaApp - ajustes de segurança (advisors) + agendamento do tick

-- só quem precisa chama cada função; anon nunca
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.spawn_from_series(uuid, timestamptz) from authenticated;
revoke execute on function public.tick_tasks() from authenticated;
grant execute on function public.is_family(), public.join_family(text), public.member_has_pin(uuid),
  public.verify_pin(uuid, text), public.set_pin(uuid, text, text), public.start_series(uuid) to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

alter function public.task_due(text, timestamptz) set search_path = public;

-- login anônimo é ilimitado: além do limite por aparelho, um limite global de tentativas erradas
alter table public.join_attempts add column ok boolean not null default false;
create index on public.join_attempts (at);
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
  if coalesce(ok, false) then
    insert into devices(user_id) values (auth.uid()) on conflict do nothing;
    return true;
  end if;
  return false;
end $$;
revoke execute on function public.join_family(text) from public, anon;
grant execute on function public.join_family(text) to authenticated;

-- pg_cron: vence tarefas e cria a próxima das séries a cada 5 min; limpa tentativas antigas
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('tick', '*/5 * * * *', 'select public.tick_tasks()');
select cron.schedule('limpa-tentativas', '0 4 * * *', $$delete from public.join_attempts where at < now() - interval '7 days'$$);
