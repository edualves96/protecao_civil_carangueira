// Ligação ao Supabase sem bibliotecas: pedidos à base de dados (PostgREST), ao armazenamento
// das fotografias e à autenticação dos administradores. Ver supabase/schema.sql e "Servidor"
// no README. Os residentes não têm conta: enviam relatos e sugestões com a chave pública,
// e as regras da base de dados não lhes deixam ler os dos outros.

import { SUPABASE_URL, SUPABASE_CHAVE, servidorConfigurado } from './config.js';
import { ler, guardar } from './store.js';

export { servidorConfigurado };

const CHAVE_SESSAO = 'sessao';

// Um pedido ao Supabase. Devolve o JSON da resposta; em erro, lança um Error com .status.
export async function pedir(caminho, { metodo = 'GET', corpo, cabecalhos = {}, token, espera = 25000 } = {}) {
  const h = { apikey: SUPABASE_CHAVE, ...cabecalhos };
  if (token) h.Authorization = `Bearer ${token}`;
  let body = corpo;
  if (corpo !== undefined && !(corpo instanceof Blob)) {
    h['Content-Type'] = 'application/json';
    body = JSON.stringify(corpo);
  }
  const controlo = new AbortController();
  const limite = setTimeout(() => controlo.abort(), espera);
  try {
    const r = await fetch(`${SUPABASE_URL}${caminho}`, { method: metodo, headers: h, body, signal: controlo.signal });
    const texto = await r.text();
    let dados = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch { dados = texto; }
    if (!r.ok) {
      const erro = new Error(dados?.message || dados?.msg || dados?.error_description || dados?.error || `HTTP ${r.status}`);
      erro.status = r.status;
      erro.codigo = dados?.code || dados?.error_code || dados?.error || '';
      throw erro;
    }
    return dados;
  } finally {
    clearTimeout(limite);
  }
}

// Erro de rede (sem internet) ou do servidor? Para dizer à pessoa o que aconteceu.
export const semRede = (erro) => !erro?.status;

/* ---------- Fotografias ---------- */

export function enviarFoto(caminho, blob) {
  return pedir(`/storage/v1/object/fotos/${caminho}`, { metodo: 'POST', corpo: blob, cabecalhos: { 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'false' }, espera: 60000 });
}

// Endereço temporário (1 hora) para um administrador ver uma fotografia privada.
export async function enderecoFoto(caminho, token) {
  const d = await pedir(`/storage/v1/object/sign/fotos/${caminho}`, { metodo: 'POST', corpo: { expiresIn: 3600 }, token });
  return `${SUPABASE_URL}/storage/v1${d.signedURL || d.signedUrl}`;
}

/* ---------- Administradores ---------- */

export const sessao = () => ler(CHAVE_SESSAO, null);

function guardarSessao(d, email) {
  const s = {
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expira: Date.now() + (Number(d.expires_in) || 3600) * 1000,
    email: d.user?.email || email || sessao()?.email || '',
  };
  guardar(CHAVE_SESSAO, s);
  window.dispatchEvent(new CustomEvent('pcc:sessao'));
  return s;
}

export async function entrar(email, palavraPasse) {
  const d = await pedir('/auth/v1/token?grant_type=password', { metodo: 'POST', corpo: { email, password: palavraPasse } });
  return guardarSessao(d, email);
}

// Convite de administrador (ligação #/convite?t=…, criada na administração): troca o código pela
// sessão só quando a pessoa toca em "Aceitar convite", para as pré-visualizações não o gastarem.
export async function aceitarConvite(codigo) {
  const d = await pedir('/auth/v1/verify', { metodo: 'POST', corpo: { type: 'invite', token_hash: codigo } });
  if (!d?.access_token) {
    const e = new Error('O convite não é válido.');
    e.status = 400;
    throw e;
  }
  return guardarSessao(d);
}

// O token de acesso, renovado se estiver a acabar. Sem sessão (ou se a renovação for
// recusada), devolve null.
export async function tokenValido() {
  const s = sessao();
  if (!s) return null;
  if (Date.now() < s.expira - 60000) return s.access_token;
  try {
    const d = await pedir('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', corpo: { refresh_token: s.refresh_token } });
    return guardarSessao(d).access_token;
  } catch (erro) {
    if (erro.status === 400 || erro.status === 401 || erro.status === 403) sair();
    return null;
  }
}

export function sair() {
  const s = sessao();
  guardar(CHAVE_SESSAO, null);
  window.dispatchEvent(new CustomEvent('pcc:sessao'));
  if (s?.access_token) pedir('/auth/v1/logout', { metodo: 'POST', token: s.access_token }).catch(() => {});
}

export const eAdmin = (token) => pedir('/rest/v1/rpc/e_admin', { metodo: 'POST', corpo: {}, token });

export const pedirNovaPalavraPasse = (email) => pedir(
  `/auth/v1/recover?redirect_to=${encodeURIComponent(`${location.origin}${location.pathname}`)}`,
  { metodo: 'POST', corpo: { email } },
);

export async function mudarPalavraPasse(palavraPasse) {
  const token = await tokenValido();
  if (!token) throw new Error('A sessão terminou. Abra outra vez a ligação do email.');
  const d = await pedir('/auth/v1/user', { metodo: 'PUT', corpo: { password: palavraPasse }, token });
  if (d?.email) guardar(CHAVE_SESSAO, { ...sessao(), email: d.email });
  return d;
}

// As ligações dos emails do Supabase (convite e nova palavra-passe) voltam à app com a sessão
// no endereço: upcc.pt/#access_token=…&type=invite. Lê-a antes da navegação da app e devolve
// a rota a abrir; com um erro (ligação expirada, por exemplo), guarda-o para o mostrar.
export function lerLigacaoDoEmail() {
  const h = location.hash;
  if (/^#access_token=/.test(h)) {
    const p = new URLSearchParams(h.slice(1));
    guardarSessao({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in') });
    const tipo = p.get('type');
    return tipo === 'invite' || tipo === 'recovery' || tipo === 'signup' ? '#/admin/palavra-passe' : '#/admin';
  }
  if (/^#error=/.test(h)) {
    const p = new URLSearchParams(h.slice(1));
    guardar('erro-ligacao', p.get('error_code') === 'otp_expired'
      ? 'A ligação do email já expirou. Peça uma nova em "Esqueci-me da palavra-passe".'
      : (p.get('error_description') || 'A ligação do email não funcionou.').replace(/\+/g, ' '));
    return '#/admin';
  }
  return null;
}
