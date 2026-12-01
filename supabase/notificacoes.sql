-- Proteção Civil Caranguejeira: notificações no telemóvel (fase 4).
--
-- Corra este ficheiro DEPOIS de schema.sql: SQL Editor → New query → cole tudo → Run.
-- Pode correr outra vez sem estragar nada.
--
-- Na primeira vez, o resultado mostra uma linha "push_token": é o código de envio. Copie-o para
-- o GitHub (Settings → Secrets and variables → Actions → New repository secret, nome PUSH_TOKEN).
-- Só aparece uma vez. Se o perder, crie outro com:  select public.push_novo_token();
-- (e substitua o segredo no GitHub).
--
-- Quem vê o quê:
--   • Cada telemóvel regista a sua inscrição (o endereço que o navegador dá para as notificações,
--     os temas escolhidos e os códigos dos seus relatos) só pelas funções push_registar e
--     push_remover. Ninguém lê a lista com a chave pública da app.
--   • O envio (GitHub Actions, scripts/push.mjs) lê a lista com o código de envio, que só existe
--     nos segredos do GitHub e aqui em forma cifrada (como uma palavra-passe).
--   • Os avisos da Unidade Local dos últimos 7 dias são públicos; só os admins os escrevem.

-- ---------------------------------------------------------------------------
-- Inscrições dos telemóveis
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscricoes (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) between 20 and 1000),
  p256dh text not null check (char_length(p256dh) between 40 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  temas text[] not null default array['fogo', 'ipma', 'chuva', 'unidade', 'relato'],
  relatos uuid[] not null default '{}',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.push_subscricoes enable row level security;
-- Sem políticas: com a chave pública não se lê nem se escreve diretamente.

drop trigger if exists push_subscricoes_atualizado on public.push_subscricoes;
create trigger push_subscricoes_atualizado before update on public.push_subscricoes
  for each row execute function public.tocar_atualizado();
drop trigger if exists push_subscricoes_travar on public.push_subscricoes;
create trigger push_subscricoes_travar before insert on public.push_subscricoes
  for each row execute function public.travar_envios('30');

-- Regista (ou atualiza) a inscrição deste telemóvel.
create or replace function public.push_registar(
  p_endpoint text, p_p256dh text, p_auth text, p_temas text[], p_relatos uuid[] default '{}'
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from unnest(p_temas) t where t not in ('fogo', 'ipma', 'chuva', 'unidade', 'relato')) then
    raise exception 'Tema desconhecido.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_relatos), 0) > 100 then
    raise exception 'Demasiados relatos.' using errcode = '22023';
  end if;
  insert into public.push_subscricoes (endpoint, p256dh, auth, temas, relatos)
  values (p_endpoint, p_p256dh, p_auth, coalesce(p_temas, '{}'), coalesce(p_relatos, '{}'))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, temas = excluded.temas, relatos = excluded.relatos;
end $$;

-- Apaga a inscrição deste telemóvel (quando desliga as notificações).
create or replace function public.push_remover(p_endpoint text) returns void
language sql security definer set search_path = public
as $$ delete from public.push_subscricoes where endpoint = p_endpoint $$;

revoke all on function public.push_registar(text, text, text, text[], uuid[]) from public;
revoke all on function public.push_remover(text) from public;
grant execute on function public.push_registar(text, text, text, text[], uuid[]) to anon, authenticated;
grant execute on function public.push_remover(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Avisos da Unidade Local (escritos na administração, enviados a todos)
-- ---------------------------------------------------------------------------
create table if not exists public.avisos_unidade (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  titulo text not null check (char_length(titulo) between 3 and 80),
  texto text not null check (char_length(texto) between 3 and 300),
  enviado_em timestamptz,     -- quando o envio os mandou para os telemóveis
  enviados int                -- para quantos telemóveis
);
alter table public.avisos_unidade enable row level security;

drop policy if exists "avisos: os recentes são públicos" on public.avisos_unidade;
create policy "avisos: os recentes são públicos" on public.avisos_unidade
  for select to anon, authenticated using (criado_em > now() - interval '7 days' or public.e_admin());
drop policy if exists "avisos: os admins escrevem" on public.avisos_unidade;
create policy "avisos: os admins escrevem" on public.avisos_unidade
  for insert to authenticated with check (public.e_admin() and enviado_em is null and enviados is null);
drop policy if exists "avisos: os admins apagam" on public.avisos_unidade;
create policy "avisos: os admins apagam" on public.avisos_unidade
  for delete to authenticated using (public.e_admin());

grant select on public.avisos_unidade to anon, authenticated;
grant insert, delete on public.avisos_unidade to authenticated;

-- ---------------------------------------------------------------------------
-- O que já foi enviado (para não repetir)
-- ---------------------------------------------------------------------------
create table if not exists public.push_enviados (
  chave text primary key check (char_length(chave) <= 200),   -- por exemplo "fogo:2026120012345"
  enviado_em timestamptz not null default now()
);
alter table public.push_enviados enable row level security;

-- Último estado de cada relato que já foi avisado a quem o enviou.
create table if not exists public.push_relatos_avisados (
  relato_id uuid primary key references public.relatos (id) on delete cascade,
  estado text not null
);
alter table public.push_relatos_avisados enable row level security;

-- Os relatos que já existiam não geram avisos antigos.
insert into public.push_relatos_avisados (relato_id, estado)
select id, estado from public.relatos
on conflict (relato_id) do nothing;

-- ---------------------------------------------------------------------------
-- Código de envio (só o GitHub Actions o tem)
-- ---------------------------------------------------------------------------
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  token_hash text not null,
  criado_em timestamptz not null default now()
);
alter table public.push_config enable row level security;

-- Cria um código de envio novo e devolve-o (só fica guardado cifrado).
create or replace function public.push_novo_token() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into public.push_config (id, token_hash) values (1, extensions.crypt(t, extensions.gen_salt('bf')))
  on conflict (id) do update set token_hash = excluded.token_hash, criado_em = now();
  return t;
end $$;

create or replace function public.push_token_valido(p_token text) returns boolean
language sql stable security definer set search_path = public, extensions
as $$ select exists (select 1 from public.push_config c where c.token_hash = extensions.crypt(coalesce(p_token, ''), c.token_hash)) $$;

revoke all on function public.push_novo_token() from public, anon, authenticated;
revoke all on function public.push_token_valido(text) from public, anon, authenticated;

-- O que o envio precisa: as inscrições, o que já foi enviado, os avisos da Unidade por enviar
-- e os relatos que mudaram de estado.
create or replace function public.push_ciclo(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.push_token_valido(p_token) then
    raise exception 'Código de envio inválido.' using errcode = '28000';
  end if;
  return jsonb_build_object(
    'subscricoes', coalesce((select jsonb_agg(jsonb_build_object(
        'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'temas', s.temas, 'relatos', s.relatos))
      from public.push_subscricoes s), '[]'::jsonb),
    'enviados', coalesce((select jsonb_agg(e.chave) from public.push_enviados e), '[]'::jsonb),
    'avisos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto) order by a.criado_em)
      from public.avisos_unidade a where a.enviado_em is null), '[]'::jsonb),
    'relatos', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'estado', r.estado))
      from public.relatos r left join public.push_relatos_avisados v on v.relato_id = r.id
      where r.estado is distinct from v.estado), '[]'::jsonb)
  );
end $$;

-- Depois de enviar: marca o que foi enviado e apaga as inscrições que já não existem.
create or replace function public.push_concluir(
  p_token text,
  p_chaves text[] default '{}',
  p_avisos jsonb default '[]',     -- [{ "id": "...", "enviados": 12 }]
  p_relatos jsonb default '[]',    -- [{ "id": "...", "estado": "resolvido" }]
  p_remover text[] default '{}'
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.push_token_valido(p_token) then
    raise exception 'Código de envio inválido.' using errcode = '28000';
  end if;
  insert into public.push_enviados (chave) select distinct unnest(p_chaves) on conflict (chave) do nothing;
  update public.avisos_unidade a set enviado_em = now(), enviados = x.enviados
    from jsonb_to_recordset(p_avisos) as x(id uuid, enviados int)
    where a.id = x.id and a.enviado_em is null;
  insert into public.push_relatos_avisados (relato_id, estado)
    select x.id, x.estado from jsonb_to_recordset(p_relatos) as x(id uuid, estado text)
    where exists (select 1 from public.relatos r where r.id = x.id)
    on conflict (relato_id) do update set estado = excluded.estado;
  delete from public.push_subscricoes where endpoint = any(p_remover);
  delete from public.push_enviados where enviado_em < now() - interval '30 days';
end $$;

revoke all on function public.push_ciclo(text) from public;
revoke all on function public.push_concluir(text, text[], jsonb, jsonb, text[]) from public;
grant execute on function public.push_ciclo(text) to anon, authenticated;
grant execute on function public.push_concluir(text, text[], jsonb, jsonb, text[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Código de envio: só se cria na primeira vez
-- ---------------------------------------------------------------------------
select case
  when exists (select 1 from public.push_config) then 'Já existe um código de envio. Para criar outro: select public.push_novo_token();'
  else public.push_novo_token()
end as push_token;
