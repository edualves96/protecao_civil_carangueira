-- Proteção Civil Caranguejeira: assistente (fase 5) — definições, estatísticas e limites.
--
-- Corra este ficheiro DEPOIS de schema.sql: SQL Editor → New query → cole tudo → Run.
-- Pode correr outra vez sem estragar nada.
--
-- Na primeira vez, o resultado mostra uma linha "assistente_token": é o código que a função do
-- assistente (supabase/functions/assistente) usa para falar com a base de dados. Copie-o para os
-- segredos da função (Edge Functions → Secrets → nome ASSISTENTE_TOKEN). Só aparece uma vez.
-- Se o perder:  select public.assistente_novo_token();   (e substitua o segredo)
--
-- O assistente começa DESLIGADO. Liga-se na administração (separador "Assistente") depois de a
-- função e a chave da Anthropic estarem prontas.
--
-- O que fica guardado: as definições (ligado, modelo, limite, voz), contagens por dia (aberturas,
-- perguntas, perguntas por voz, respostas ouvidas, toques nas ligações e nos telefones,
-- emergências, recusas por limite, erros, custo) e, durante um dia, a hora de cada pergunta com
-- um resumo (hash) do endereço de rede, para limitar as perguntas por pessoa.
-- As perguntas e as respostas NÃO são guardadas.

-- ---------------------------------------------------------------------------
-- Definições (uma linha), mudadas pelos administradores
-- ---------------------------------------------------------------------------
create table if not exists public.assistente_definicoes (
  id int primary key default 1 check (id = 1),
  ativo boolean not null default false,
  modelo text not null default 'claude-haiku-5-5'
    check (modelo in ('claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5')),
  limite_mensal numeric(10, 2) not null default 10 check (limite_mensal between 0 and 1000), -- dólares
  voz boolean not null default true,              -- ditar a pergunta e ouvir a resposta
  por_hora int not null default 20 check (por_hora between 1 and 500),       -- perguntas por pessoa, por hora
  global_hora int not null default 300 check (global_hora between 1 and 10000), -- perguntas de toda a gente, por hora
  atualizado_em timestamptz not null default now()
);
alter table public.assistente_definicoes enable row level security;
insert into public.assistente_definicoes (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Estatísticas por dia (hora de Portugal)
-- ---------------------------------------------------------------------------
create table if not exists public.assistente_dia (
  dia date primary key,
  aberturas int not null default 0,     -- vezes que o ecrã do assistente foi aberto
  perguntas int not null default 0,     -- perguntas respondidas
  por_voz int not null default 0,       -- dessas, ditadas por voz
  ouvidas int not null default 0,       -- toques em "Ouvir a resposta"
  ligacoes int not null default 0,      -- toques nas ligações para ecrãs da app
  telefones int not null default 0,     -- toques nos números de telefone sugeridos
  emergencias int not null default 0,   -- respostas que mandaram ligar 112
  limites int not null default 0,       -- perguntas recusadas por limite (pessoa, hora ou mês)
  erros int not null default 0,         -- perguntas que falharam
  custo numeric(12, 6) not null default 0,  -- dólares
  tokens_entrada bigint not null default 0,
  tokens_saida bigint not null default 0
);
alter table public.assistente_dia enable row level security;

create table if not exists public.assistente_pedidos (
  id bigserial primary key,
  quem text not null check (char_length(quem) <= 80),
  em timestamptz not null default now()
);
create index if not exists assistente_pedidos_quem_em on public.assistente_pedidos (quem, em);
alter table public.assistente_pedidos enable row level security;
-- Sem políticas: com a chave pública não se lê nem se escreve. Só pelas funções abaixo.

create or replace function public.assistente_hoje() returns date
language sql stable as $$ select (now() at time zone 'Europe/Lisbon')::date $$;

-- ---------------------------------------------------------------------------
-- Código da função do assistente (só ela o tem, nos segredos do Supabase)
-- ---------------------------------------------------------------------------
create table if not exists public.assistente_config (
  id int primary key default 1 check (id = 1),
  token_hash text not null,
  criado_em timestamptz not null default now()
);
alter table public.assistente_config enable row level security;

create or replace function public.assistente_novo_token() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into public.assistente_config (id, token_hash) values (1, extensions.crypt(t, extensions.gen_salt('bf')))
  on conflict (id) do update set token_hash = excluded.token_hash, criado_em = now();
  return t;
end $$;

create or replace function public.assistente_token_valido(p_token text) returns boolean
language sql stable security definer set search_path = public, extensions
as $$ select exists (select 1 from public.assistente_config c where c.token_hash = extensions.crypt(coalesce(p_token, ''), c.token_hash)) $$;

revoke all on function public.assistente_novo_token() from public, anon, authenticated;
revoke all on function public.assistente_token_valido(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Para a app (chave pública): o assistente está ligado? A voz está ligada?
-- ---------------------------------------------------------------------------
create or replace function public.assistente_estado() returns jsonb
language sql stable security definer set search_path = public
as $$ select jsonb_build_object('ativo', d.ativo, 'voz', d.voz) from public.assistente_definicoes d where d.id = 1 $$;

-- Contagens que a app envia (aberturas e toques). Só estes eventos.
create or replace function public.assistente_contar(p_evento text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_evento not in ('abrir', 'ouvir', 'ligacao', 'telefone') then return; end if;
  insert into public.assistente_dia (dia) values (public.assistente_hoje()) on conflict (dia) do nothing;
  execute format('update public.assistente_dia set %I = %I + 1 where dia = $1',
    case p_evento when 'abrir' then 'aberturas' when 'ouvir' then 'ouvidas' when 'ligacao' then 'ligacoes' else 'telefones' end,
    case p_evento when 'abrir' then 'aberturas' when 'ouvir' then 'ouvidas' when 'ligacao' then 'ligacoes' else 'telefones' end)
  using public.assistente_hoje();
end $$;

revoke all on function public.assistente_estado() from public;
revoke all on function public.assistente_contar(text) from public;
grant execute on function public.assistente_estado() to anon, authenticated;
grant execute on function public.assistente_contar(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Para a função do assistente (com o código)
-- ---------------------------------------------------------------------------

-- Antes de cada pergunta: está ligado? Há orçamento este mês? Esta pessoa (e toda a gente) não
-- está a perguntar demais? Se puder, regista o pedido. Devolve o estado e o modelo a usar.
create or replace function public.assistente_pedir(p_token text, p_quem text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d public.assistente_definicoes;
  gasto numeric;
  n int;
  recusa text;
begin
  if not public.assistente_token_valido(p_token) then
    raise exception 'Código do assistente inválido.' using errcode = '28000';
  end if;
  select * into d from public.assistente_definicoes where id = 1;
  if not d.ativo then return jsonb_build_object('estado', 'desligado'); end if;

  select coalesce(sum(custo), 0) into gasto from public.assistente_dia
    where date_trunc('month', dia) = date_trunc('month', public.assistente_hoje());
  if gasto >= d.limite_mensal then recusa := 'limite_mensal'; end if;
  if recusa is null then
    select count(*) into n from public.assistente_pedidos where quem = p_quem and em > now() - interval '1 hour';
    if n >= d.por_hora then recusa := 'limite_pessoa'; end if;
  end if;
  if recusa is null then
    select count(*) into n from public.assistente_pedidos where em > now() - interval '1 hour';
    if n >= d.global_hora then recusa := 'limite_global'; end if;
  end if;

  if recusa is not null then
    insert into public.assistente_dia (dia, limites) values (public.assistente_hoje(), 1)
    on conflict (dia) do update set limites = public.assistente_dia.limites + 1;
    return jsonb_build_object('estado', recusa);
  end if;

  insert into public.assistente_pedidos (quem) values (p_quem);
  delete from public.assistente_pedidos where em < now() - interval '1 day';
  return jsonb_build_object('estado', 'ok', 'modelo', d.modelo);
end $$;

-- Depois de cada pergunta: soma às estatísticas do dia (custo em dólares).
create or replace function public.assistente_registar(
  p_token text, p_ok boolean, p_voz boolean, p_emergencia boolean,
  p_custo numeric, p_entrada bigint, p_saida bigint
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.assistente_token_valido(p_token) then
    raise exception 'Código do assistente inválido.' using errcode = '28000';
  end if;
  insert into public.assistente_dia (dia) values (public.assistente_hoje()) on conflict (dia) do nothing;
  update public.assistente_dia set
    perguntas = perguntas + case when p_ok then 1 else 0 end,
    por_voz = por_voz + case when p_ok and p_voz then 1 else 0 end,
    emergencias = emergencias + case when p_ok and p_emergencia then 1 else 0 end,
    erros = erros + case when p_ok then 0 else 1 end,
    custo = custo + greatest(coalesce(p_custo, 0), 0),
    tokens_entrada = tokens_entrada + greatest(coalesce(p_entrada, 0), 0),
    tokens_saida = tokens_saida + greatest(coalesce(p_saida, 0), 0)
  where dia = public.assistente_hoje();
end $$;

revoke all on function public.assistente_pedir(text, text) from public;
revoke all on function public.assistente_registar(text, boolean, boolean, boolean, numeric, bigint, bigint) from public;
grant execute on function public.assistente_pedir(text, text) to anon, authenticated;
grant execute on function public.assistente_registar(text, boolean, boolean, boolean, numeric, bigint, bigint) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Para a administração (separador "Assistente")
-- ---------------------------------------------------------------------------

-- Definições e estatísticas: este mês, os meses anteriores e os últimos 14 dias.
create or replace function public.assistente_painel() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  hoje date := public.assistente_hoje();
begin
  if not public.e_admin() then
    raise exception 'Só os administradores veem o painel do assistente.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'definicoes', (select to_jsonb(d) - 'id' from public.assistente_definicoes d where d.id = 1),
    'meses', coalesce((
      select jsonb_agg(m order by m->>'mes' desc) from (
        select jsonb_build_object(
          'mes', to_char(date_trunc('month', dia), 'YYYY-MM'),
          'aberturas', sum(aberturas), 'perguntas', sum(perguntas), 'por_voz', sum(por_voz),
          'ouvidas', sum(ouvidas), 'ligacoes', sum(ligacoes), 'telefones', sum(telefones),
          'emergencias', sum(emergencias), 'limites', sum(limites), 'erros', sum(erros),
          'custo', sum(custo), 'tokens_entrada', sum(tokens_entrada), 'tokens_saida', sum(tokens_saida)
        ) as m
        from public.assistente_dia
        where dia > hoje - interval '6 months'
        group by date_trunc('month', dia)
      ) x), '[]'::jsonb),
    'dias', coalesce((
      select jsonb_agg(jsonb_build_object('dia', dia, 'aberturas', aberturas, 'perguntas', perguntas, 'por_voz', por_voz, 'custo', custo) order by dia)
      from public.assistente_dia where dia > hoje - 14), '[]'::jsonb)
  );
end $$;

-- Mudar as definições (só os administradores).
create or replace function public.assistente_definir(
  p_ativo boolean, p_modelo text, p_limite numeric, p_voz boolean, p_por_hora int default null, p_global_hora int default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.e_admin() then
    raise exception 'Só os administradores mudam o assistente.' using errcode = '42501';
  end if;
  update public.assistente_definicoes set
    ativo = coalesce(p_ativo, ativo),
    modelo = coalesce(p_modelo, modelo),
    limite_mensal = coalesce(p_limite, limite_mensal),
    voz = coalesce(p_voz, voz),
    por_hora = coalesce(p_por_hora, por_hora),
    global_hora = coalesce(p_global_hora, global_hora),
    atualizado_em = now()
  where id = 1;
end $$;

revoke all on function public.assistente_painel() from public, anon;
revoke all on function public.assistente_definir(boolean, text, numeric, boolean, int, int) from public, anon;
grant execute on function public.assistente_painel() to authenticated;
grant execute on function public.assistente_definir(boolean, text, numeric, boolean, int, int) to authenticated;

-- ---------------------------------------------------------------------------
-- Código do assistente: só se cria na primeira vez
-- ---------------------------------------------------------------------------
select case
  when exists (select 1 from public.assistente_config) then 'Já existe um código do assistente. Para criar outro: select public.assistente_novo_token();'
  else public.assistente_novo_token()
end as assistente_token;
