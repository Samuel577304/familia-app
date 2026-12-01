-- saudação da tela de boas-vindas por pessoa ("Bem-vindo" / "Bem-vinda"); valores reais ficam no seed.local.sql
alter table public.members add column welcome text not null default 'Bem-vindo'
  check (welcome in ('Bem-vindo', 'Bem-vinda'));
grant select (welcome) on public.members to authenticated;
