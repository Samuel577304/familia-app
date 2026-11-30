-- join_family: sessão de um usuário que não existe mais dá mensagem amigável (em vez de erro de chave estrangeira)
create or replace function public.join_family(code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare ok boolean;
begin
  if auth.uid() is null then return false; end if;
  if not exists (select 1 from auth.users where id = auth.uid()) then
    raise exception 'A sessão deste aparelho expirou. Feche e abra o app de novo.';
  end if;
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
revoke execute on function public.join_family(text) from public, anon;
grant execute on function public.join_family(text) to authenticated;
