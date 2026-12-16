-- Proteção Civil Caranguejeira: gerir os administradores na própria app.
--
-- Corra este ficheiro DEPOIS de schema.sql: SQL Editor → New query → cole tudo → Run.
-- Pode correr outra vez sem estragar nada.
--
-- • Listar e remover administradores faz-se aqui, na base de dados (só os administradores podem).
-- • Acrescentar um administrador precisa de criar a conta de entrada: isso faz a função
--   supabase/functions/admins, que cria um convite e devolve uma ligação para o administrador
--   enviar à pessoa (sem email do Supabase). A pessoa toca em "Aceitar convite" e escolhe a
--   palavra-passe.
-- • Ninguém se pode remover a si próprio, e o último administrador nunca é removido: assim, a app
--   nunca fica sem quem a gira.

alter table public.admins add column if not exists adicionado_por uuid references auth.users (id) on delete set null;

-- A lista dos administradores, com o email e a última entrada (estão em auth.users, que a app
-- não lê diretamente).
create or replace function public.admins_listar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.e_admin() then
    raise exception 'Só os administradores veem a lista de administradores.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id', a.user_id,
      'nome', a.nome,
      'email', u.email,
      'criado_em', a.criado_em,
      'ultimo_acesso', u.last_sign_in_at,
      'convite_pendente', u.last_sign_in_at is null,
      'adicionado_por', (select p.nome from public.admins p where p.user_id = a.adicionado_por),
      'eu', a.user_id = auth.uid()
    ) order by a.criado_em)
    from public.admins a join auth.users u on u.id = a.user_id
  ), '[]'::jsonb);
end $$;

-- Remover um administrador: deixa logo de ter acesso (e_admin() é verificado em cada pedido).
-- A conta de entrada fica, mas sem acesso a nada.
create or replace function public.admins_remover(p_user_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.e_admin() then
    raise exception 'Só os administradores removem administradores.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Não se pode remover a si próprio. Peça a outro administrador.' using errcode = 'P0001';
  end if;
  -- Dois administradores a removerem-se um ao outro ao mesmo tempo não deixam a app sem nenhum.
  lock table public.admins in exclusive mode;
  if not exists (select 1 from public.admins where user_id = p_user_id) then
    raise exception 'Esta pessoa já não é administradora.' using errcode = 'P0002';
  end if;
  if (select count(*) from public.admins) <= 1 then
    raise exception 'A app tem de ficar com pelo menos um administrador.' using errcode = 'P0001';
  end if;
  delete from public.admins where user_id = p_user_id;
end $$;

revoke all on function public.admins_listar() from public, anon;
revoke all on function public.admins_remover(uuid) from public, anon;
grant execute on function public.admins_listar() to authenticated;
grant execute on function public.admins_remover(uuid) to authenticated;

-- Só para a função "admins" (com a chave secreta): a conta que já existe com este email.
create or replace function public.admins_id_por_email(p_email text) returns uuid
language sql stable security definer set search_path = public
as $$ select u.id from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1 $$;
revoke all on function public.admins_id_por_email(text) from public, anon, authenticated;
grant execute on function public.admins_id_por_email(text) to service_role;
