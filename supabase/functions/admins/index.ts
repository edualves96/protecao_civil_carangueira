// Acrescentar um administrador a partir da app (Supabase Edge Function, Deno).
//
// Quem chama tem de ser administrador: a função confirma-o com a sessão de quem pede
// (rpc e_admin com o token dessa pessoa). Depois, com a chave secreta do projeto (que só existe
// aqui, no Supabase, e nunca vai para a app), cria um convite SEM enviar email e devolve uma
// ligação https://upcc.pt/#/convite?t=… para o administrador enviar à pessoa como quiser
// (WhatsApp, SMS, email). A ligação só é usada quando a pessoa toca em "Aceitar convite" na app,
// por isso as pré-visualizações e os antivírus do email não a gastam.
//
// Na função, desligue "Verify JWT" (ver supabase/config.toml). Não precisa de segredos novos: o
// Supabase dá à função as chaves do projeto. Remover administradores faz-se na base de dados
// (supabase/administradores.sql), sem esta função.

import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const SITE = "https://upcc.pt/";
const ORIGENS = ["https://upcc.pt", "http://localhost:8000", "http://localhost:8002"];
const env = (k: string): string => (globalThis as any).Deno?.env.get(k) ?? "";
const json = (k: string): Record<string, string> => { try { return JSON.parse(env(k) || "{}"); } catch { return {}; } };

const SUPABASE_URL = env("SUPABASE_URL") || "https://oxvfkpmphzgpwmyrdjhu.supabase.co";
// Chaves novas (publishable / secret) e, se ainda não existirem, as antigas (anon / service_role).
const CHAVE_PUBLICA = json("SUPABASE_PUBLISHABLE_KEYS").default || env("SUPABASE_ANON_KEY");
const CHAVE_SECRETA = json("SUPABASE_SECRET_KEYS").default || env("SUPABASE_SERVICE_ROLE_KEY");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const limpo = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

function cabecalhos(origem: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origem && ORIGENS.includes(origem) ? origem : ORIGENS[0],
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
  };
}

// Quem pede: o id da pessoa, se a sessão for válida e ela for administradora; senão null.
export async function quemPede(token: string, criar = createClient): Promise<string | null> {
  if (!token || !CHAVE_PUBLICA) return null;
  const sb = criar(SUPABASE_URL, CHAVE_PUBLICA, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u, error: eu } = await sb.auth.getUser(token);
  if (eu || !u?.user?.id) return null;
  const { data: admin, error: ea } = await sb.rpc("e_admin");
  if (ea || admin !== true) return null;
  return u.user.id;
}

export function validar(corpo: any): { email: string; nome: string } | { erro: string } {
  const email = limpo(corpo?.email).toLowerCase();
  const nome = limpo(corpo?.nome);
  if (!EMAIL.test(email) || email.length > 200) return { erro: "email" };
  if (nome.length < 2 || nome.length > 120) return { erro: "nome" };
  return { email, nome };
}

export async function acrescentar(email: string, nome: string, porQuem: string, criar = createClient) {
  const admin = criar(SUPABASE_URL, CHAVE_SECRETA, { auth: { persistSession: false, autoRefreshToken: false } });

  // Convite sem email: cria a conta (por confirmar) e devolve o código do convite.
  const { data, error } = await admin.auth.admin.generateLink({
    type: "invite",
    email,
    options: { redirectTo: `${SITE}#/admin` },
  });

  let userId: string | null = data?.user?.id ?? null;
  let jaTinhaConta = false;
  if (error) {
    // Já existe uma conta com este email (por exemplo, alguém que já foi administrador).
    const existe = (error as any).code === "email_exists" || (error as any).status === 422;
    if (!existe) throw new Error(`Convite: ${(error as any).message || "erro"}`);
    const { data: id, error: e2 } = await admin.rpc("admins_id_por_email", { p_email: email });
    if (e2 || !id) throw new Error("Convite: conta existente não encontrada.");
    userId = id as string;
    jaTinhaConta = true;
  }
  if (!userId) throw new Error("Convite: sem conta.");

  const { data: ja } = await admin.from("admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (ja && jaTinhaConta) return { erro: "ja_admin" };
  if (!ja) {
    const { error: e3 } = await admin.from("admins").insert({ user_id: userId, nome, adicionado_por: porQuem });
    if (e3) throw new Error(`Lista de administradores: ${e3.message}`);
  }

  const token = data?.properties?.hashed_token;
  return {
    nome,
    email,
    ja_tinha_conta: jaTinhaConta,
    ligacao: !jaTinhaConta && token ? `${SITE}#/convite?t=${encodeURIComponent(token)}` : null,
  };
}

async function responder(pedido: Request): Promise<Response> {
  const origem = pedido.headers.get("origin");
  const h = cabecalhos(origem);
  const resposta = (corpo: unknown, estado = 200) => new Response(JSON.stringify(corpo), { status: estado, headers: h });
  if (pedido.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (pedido.method !== "POST") return resposta({ erro: "metodo" }, 405);
  if (origem && !ORIGENS.includes(origem)) return resposta({ erro: "origem" }, 403);
  if (!CHAVE_SECRETA || !CHAVE_PUBLICA) return resposta({ erro: "configuracao" }, 503);

  const token = (pedido.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const porQuem = await quemPede(token);
  if (!porQuem) return resposta({ erro: "nao_autorizado" }, 401);

  let corpo: any;
  try { corpo = await pedido.json(); } catch { return resposta({ erro: "pedido" }, 400); }
  const v = validar(corpo);
  if ("erro" in v) return resposta(v, 400);

  try {
    const r = await acrescentar(v.email, v.nome, porQuem);
    return resposta(r, "erro" in r ? 409 : 200);
  } catch (e) {
    console.error((e as Error).message);
    return resposta({ erro: "falhou" }, 502);
  }
}

if ((globalThis as any).Deno?.serve) {
  (globalThis as any).Deno.serve((pedido: Request) => responder(pedido).catch((e) => {
    console.error("Erro inesperado:", (e as Error).message);
    return new Response(JSON.stringify({ erro: "falhou" }), { status: 500, headers: cabecalhos(pedido.headers.get("origin")) });
  }));
}
