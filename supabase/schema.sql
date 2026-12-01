-- Proteção Civil Caranguejeira: base de dados (Supabase / Postgres).
--
-- Corra este ficheiro no projeto Supabase: SQL Editor → New query → cole tudo → Run.
-- Pode correr outra vez sem estragar nada (cada parte apaga e volta a criar as regras).
--
-- Quem vê o quê (Row Level Security):
--   • Qualquer pessoa pode ENVIAR um relato e uma sugestão, mas não pode ler os dos outros.
--   • Quem enviou um relato vê só o estado dele, com o código que ficou no seu telemóvel.
--   • As sugestões já decididas (aprovadas ou não) são públicas; nunca têm o nome de quem as fez.
--   • As estradas cortadas ativas são públicas.
--   • Só os administradores (tabela admins) veem os relatos, as fotografias e as sugestões por
--     decidir, e mudam estados.
--
-- A chave que vai na app é a "publishable" (ou "anon"): é pública por natureza e só pode o que
-- estas regras deixam. A chave "secret" / "service_role" NUNCA vai para a app nem para o GitHub.

-- ---------------------------------------------------------------------------
-- Administradores
-- ---------------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nome text check (char_length(nome) <= 120),
  criado_em timestamptz not null default now()
);
alter table public.admins enable row level security;

-- Diz se quem está a pedir é administrador. "security definer" para poder ler a tabela admins.
create or replace function public.e_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
grant execute on function public.e_admin() to anon, authenticated;

drop policy if exists "admins: os admins veem a lista" on public.admins;
create policy "admins: os admins veem a lista" on public.admins
  for select to authenticated using (public.e_admin());

grant select on public.admins to authenticated;

-- Para pôr alguém como administrador (depois de o convidar em Authentication → Users):
--   insert into public.admins (user_id, nome)
--   select id, 'Nome da pessoa' from auth.users where email = 'email@exemplo.pt';

-- Muda "atualizado_em" sempre que uma linha é alterada.
create or replace function public.tocar_atualizado() returns trigger
language plpgsql as $$ begin new.atualizado_em := now(); return new; end $$;

-- Trava simples contra envios em massa: no máximo N por minuto, para toda a gente.
create or replace function public.travar_envios() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  limite int := tg_argv[0]::int;
  n int;
begin
  execute format('select count(*) from %I.%I where criado_em > now() - interval ''1 minute''', tg_table_schema, tg_table_name) into n;
  if n >= limite then
    raise exception 'Demasiados envios num minuto. Tente daqui a pouco.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Relatos ("Reportar uma situação")
-- ---------------------------------------------------------------------------
create table if not exists public.relatos (
  id uuid primary key default gen_random_uuid(),   -- a app gera-o e guarda-o como código
  criado_em timestamptz not null default now(),
  categoria text not null check (categoria in ('arvore', 'estrada', 'inundacao', 'terreno', 'cabos', 'muro', 'outro')),
  descricao text not null check (char_length(descricao) between 3 and 2000),
  lat double precision check (lat between 39 and 41),
  lon double precision check (lon between -10 and -7),
  precisao real check (precisao >= 0 and precisao < 100000),
  local_texto text check (char_length(local_texto) <= 300),
  foto text check (char_length(foto) <= 200),        -- caminho da fotografia em "fotos"
  nome text check (char_length(nome) <= 120),
  contacto text check (char_length(contacto) <= 120),
  estado text not null default 'por_tratar' check (estado in ('por_tratar', 'em_curso', 'resolvido', 'arquivado')),
  nota text check (char_length(nota) <= 2000),       -- nota interna, só para os administradores
  atualizado_em timestamptz not null default now()
);
alter table public.relatos enable row level security;

drop trigger if exists relatos_atualizado on public.relatos;
create trigger relatos_atualizado before update on public.relatos
  for each row execute function public.tocar_atualizado();
drop trigger if exists relatos_travar on public.relatos;
create trigger relatos_travar before insert on public.relatos
  for each row execute function public.travar_envios('20');

drop policy if exists "relatos: qualquer pessoa pode enviar" on public.relatos;
create policy "relatos: qualquer pessoa pode enviar" on public.relatos
  for insert to anon, authenticated with check (estado = 'por_tratar' and nota is null);
drop policy if exists "relatos: só os admins veem" on public.relatos;
create policy "relatos: só os admins veem" on public.relatos
  for select to authenticated using (public.e_admin());
drop policy if exists "relatos: só os admins mudam" on public.relatos;
create policy "relatos: só os admins mudam" on public.relatos
  for update to authenticated using (public.e_admin()) with check (public.e_admin());
drop policy if exists "relatos: só os admins apagam" on public.relatos;
create policy "relatos: só os admins apagam" on public.relatos
  for delete to authenticated using (public.e_admin());

grant insert on public.relatos to anon, authenticated;
grant select, update, delete on public.relatos to authenticated;

-- Estado de um relato para quem o enviou: só com o código (que só essa pessoa tem).
create or replace function public.estado_relato(codigo uuid)
returns table (estado text, atualizado_em timestamptz)
language sql stable security definer set search_path = public
as $$ select r.estado, r.atualizado_em from public.relatos r where r.id = codigo $$;
grant execute on function public.estado_relato(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sugestões
-- ---------------------------------------------------------------------------
create table if not exists public.sugestoes (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  texto text not null check (char_length(texto) between 5 and 1000),
  estado text not null default 'em_analise' check (estado in ('em_analise', 'aprovada', 'nao_aprovada')),
  resposta text check (char_length(resposta) <= 1000),
  decidido_em timestamptz
);
alter table public.sugestoes enable row level security;

drop trigger if exists sugestoes_travar on public.sugestoes;
create trigger sugestoes_travar before insert on public.sugestoes
  for each row execute function public.travar_envios('20');

drop policy if exists "sugestoes: qualquer pessoa pode enviar" on public.sugestoes;
create policy "sugestoes: qualquer pessoa pode enviar" on public.sugestoes
  for insert to anon, authenticated with check (estado = 'em_analise' and resposta is null and decidido_em is null);
drop policy if exists "sugestoes: as decididas são públicas" on public.sugestoes;
create policy "sugestoes: as decididas são públicas" on public.sugestoes
  for select to anon, authenticated using (estado <> 'em_analise' or public.e_admin());
drop policy if exists "sugestoes: os admins decidem" on public.sugestoes;
create policy "sugestoes: os admins decidem" on public.sugestoes
  for update to authenticated using (public.e_admin()) with check (public.e_admin());
drop policy if exists "sugestoes: os admins apagam" on public.sugestoes;
create policy "sugestoes: os admins apagam" on public.sugestoes
  for delete to authenticated using (public.e_admin());

grant insert, select on public.sugestoes to anon, authenticated;
grant update, delete on public.sugestoes to authenticated;

-- Estado de uma sugestão ainda por decidir, para quem a enviou.
create or replace function public.estado_sugestao(codigo uuid)
returns table (estado text, resposta text)
language sql stable security definer set search_path = public
as $$ select s.estado, s.resposta from public.sugestoes s where s.id = codigo $$;
grant execute on function public.estado_sugestao(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Estradas cortadas (indicadas pelos administradores)
-- ---------------------------------------------------------------------------
create table if not exists public.cortes (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  titulo text not null check (char_length(titulo) between 3 and 140),
  descricao text check (char_length(descricao) <= 1000),
  pontos jsonb not null,                -- [[lon, lat], ...]: um ponto ou uma linha
  inicio timestamptz not null default now(),
  fim timestamptz,                      -- vazio: até ser dado como terminado
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now()
);
alter table public.cortes enable row level security;

drop trigger if exists cortes_atualizado on public.cortes;
create trigger cortes_atualizado before update on public.cortes
  for each row execute function public.tocar_atualizado();

drop policy if exists "cortes: os ativos são públicos" on public.cortes;
create policy "cortes: os ativos são públicos" on public.cortes
  for select to anon, authenticated using ((ativo and (fim is null or fim > now())) or public.e_admin());
drop policy if exists "cortes: os admins gerem" on public.cortes;
create policy "cortes: os admins gerem" on public.cortes
  for all to authenticated using (public.e_admin()) with check (public.e_admin());

grant select on public.cortes to anon, authenticated;
grant insert, update, delete on public.cortes to authenticated;

-- ---------------------------------------------------------------------------
-- Fotografias dos relatos (armazenamento privado "fotos")
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 3145728, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fotos: qualquer pessoa pode enviar para relatos" on storage.objects;
create policy "fotos: qualquer pessoa pode enviar para relatos" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = 'relatos');
drop policy if exists "fotos: só os admins veem" on storage.objects;
create policy "fotos: só os admins veem" on storage.objects
  for select to authenticated using (bucket_id = 'fotos' and public.e_admin());
drop policy if exists "fotos: só os admins apagam" on storage.objects;
create policy "fotos: só os admins apagam" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.e_admin());
