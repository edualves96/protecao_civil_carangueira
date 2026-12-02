// Área de administração (só para quem está na tabela admins do Supabase): tratar os relatos,
// decidir as sugestões e indicar estradas cortadas. Entra-se com email e palavra-passe;
// as contas são criadas por convite no Supabase (ver "Servidor" no README).
// Não aparece no menu sem sessão: abre-se em upcc.pt/#/admin.

import { esc, paraTel } from './conteudo.js';
import { icon } from './icons.js';
import { ler, guardar } from './store.js';
import {
  pedir, sessao, entrar, sair, tokenValido, eAdmin, pedirNovaPalavraPasse, mudarPalavraPasse,
  enderecoFoto, servidorConfigurado, semRede,
} from './servidor.js';
import { nomeCategoria, ESTADOS } from './relatos.js';
import { quando } from './ipma.js';
import { criarMapa } from './mapa.js';
import { ondeFica } from './localizacao.js';
import { carregarMapa } from './mapabase.js';

const SECOES = [['relatos', 'Relatos'], ['sugestoes', 'Sugestões'], ['cortes', 'Estradas cortadas'], ['avisos', 'Avisos'], ['assistente', 'Assistente']];
const ESTADOS_SUG = { em_analise: 'Em análise', aprovada: 'Aprovada', nao_aprovada: 'Não aprovada' };
let filtroRelatos = 'abertos';

async function api(caminho, opcoes = {}) {
  const token = await tokenValido();
  if (!token) { const e = new Error('A sessão terminou. Entre outra vez.'); e.status = 401; throw e; }
  return pedir(caminho, { ...opcoes, token });
}
// Muda de secção; se o endereço já for esse (por exemplo depois de entrar), volta a desenhar.
function irPara(zona, sub) {
  const alvo = `#/admin/${sub}`;
  if (location.hash === alvo) iniciar(zona, sub);
  else location.hash = alvo;
}
const mensagemErro = (e) => {
  if (semRede(e)) return 'Sem internet. Tente outra vez quando houver rede.';
  // O envio de emails do Supabase tem um limite por hora (convites e palavras-passe).
  if (e.status === 429 || /rate limit/i.test(e.message)) return 'Foram enviados demasiados emails numa hora. Tente outra vez mais tarde.';
  return e.message;
};

export function corpoAdmin() {
  return '<div data-adm><p class="nota">A carregar…</p></div>';
}

export function montarAdmin(raiz, sub) {
  const zona = raiz.querySelector('[data-adm]');
  if (!zona) return;
  if (!servidorConfigurado()) { zona.innerHTML = '<p class="nota">O servidor ainda não está configurado (app/js/config.js).</p>'; return; }
  iniciar(zona, sub || 'relatos');
}

async function iniciar(zona, sub) {
  if (sub === 'palavra-passe' && sessao()) { mostrarPalavraPasse(zona); return; }
  const token = await tokenValido();
  if (!token) { mostrarEntrar(zona); return; }
  let admin = false;
  try { admin = await eAdmin(token); } catch (e) {
    zona.innerHTML = `<p class="rel-erro-msg">${esc(mensagemErro(e))}</p>`;
    return;
  }
  if (!admin) {
    zona.innerHTML = `
      <p class="intro">A conta ${esc(sessao()?.email || '')} não é de administrador.</p>
      <p class="nota">Peça a quem gere a app para a acrescentar à lista de administradores.</p>
      <button type="button" class="av-b av-b2" data-sair>${icon('close')}<span>Sair</span></button>`;
    zona.querySelector('[data-sair]').addEventListener('click', () => { sair(); mostrarEntrar(zona); });
    return;
  }
  const secao = SECOES.some(([id]) => id === sub) ? sub : 'relatos';
  zona.innerHTML = `
    <p class="adm-quem"><span>${icon('pessoas')}${esc(sessao()?.email || '')}</span><a class="av-repor" href="#/admin/palavra-passe">Mudar a palavra-passe</a><button type="button" class="av-repor" data-sair>Sair</button></p>
    <nav class="abas" aria-label="Administração">${SECOES.map(([id, nome]) => `<a class="aba" href="#/admin/${id}"${id === secao ? ' aria-current="page"' : ''}>${nome}</a>`).join('')}</nav>
    <div data-adm-secao><p class="nota">A carregar…</p></div>`;
  zona.querySelector('[data-sair]').addEventListener('click', () => { sair(); mostrarEntrar(zona); });
  const alvo = zona.querySelector('[data-adm-secao]');
  if (secao === 'relatos') secaoRelatos(alvo);
  else if (secao === 'sugestoes') secaoSugestoes(alvo);
  else if (secao === 'avisos') secaoAvisos(alvo);
  else if (secao === 'assistente') secaoAssistente(alvo);
  else secaoCortes(alvo);
}

/* ---------- Entrar e palavra-passe ---------- */

function mostrarEntrar(zona) {
  const erroLigacao = ler('erro-ligacao', '');
  if (erroLigacao) guardar('erro-ligacao', '');
  zona.innerHTML = `
    <p class="intro">Área para os administradores da Unidade Local de Proteção Civil.</p>
    ${erroLigacao ? `<p class="rel-erro-msg">${esc(erroLigacao)}</p>` : ''}
    <form class="adm-form" data-entrar novalidate>
      <label class="fld"><span class="fld-r">Email</span><input type="email" autocomplete="username" required data-email></label>
      <label class="fld"><span class="fld-r">Palavra-passe</span><input type="password" autocomplete="current-password" required data-pp></label>
      <p class="rel-erro-msg" role="alert" data-erro></p>
      <button type="submit" class="av-b av-b1">${icon('check')}<span>Entrar</span></button>
      <button type="button" class="av-repor" data-esqueci>Esqueci-me da palavra-passe</button>
    </form>`;
  const form = zona.querySelector('[data-entrar]');
  const erro = zona.querySelector('[data-erro]');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erro.textContent = '';
    const email = zona.querySelector('[data-email]').value.trim();
    const pp = zona.querySelector('[data-pp]').value;
    if (!email || !pp) { erro.textContent = 'Escreva o email e a palavra-passe.'; return; }
    try {
      await entrar(email, pp);
      irPara(zona, 'relatos');
    } catch (e) {
      erro.textContent = e.status === 400 ? 'Email ou palavra-passe errados.' : mensagemErro(e);
    }
  });
  zona.querySelector('[data-esqueci]').addEventListener('click', async () => {
    const email = zona.querySelector('[data-email]').value.trim();
    if (!email) { erro.textContent = 'Escreva primeiro o seu email.'; return; }
    try {
      await pedirNovaPalavraPasse(email);
      erro.textContent = '';
      erro.insertAdjacentHTML('afterend', '<p class="nota">Se o email for de um administrador, recebe uma ligação para escolher uma palavra-passe nova.</p>');
    } catch (e) { erro.textContent = mensagemErro(e); }
  });
}

function mostrarPalavraPasse(zona) {
  zona.innerHTML = `
    <p class="intro">Escolha a sua palavra-passe para entrar na área de administração.</p>
    <form class="adm-form" data-pp-form novalidate>
      <label class="fld"><span class="fld-r">Palavra-passe nova</span><span class="fld-a">Pelo menos 8 caracteres.</span><input type="password" autocomplete="new-password" minlength="8" required data-pp1></label>
      <label class="fld"><span class="fld-r">Repita a palavra-passe</span><input type="password" autocomplete="new-password" minlength="8" required data-pp2></label>
      <p class="rel-erro-msg" role="alert" data-erro></p>
      <button type="submit" class="av-b av-b1">${icon('check')}<span>Guardar a palavra-passe</span></button>
    </form>`;
  zona.querySelector('[data-pp-form]').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = zona.querySelector('[data-erro]');
    const p1 = zona.querySelector('[data-pp1]').value;
    const p2 = zona.querySelector('[data-pp2]').value;
    if (p1.length < 8) { erro.textContent = 'A palavra-passe precisa de pelo menos 8 caracteres.'; return; }
    if (p1 !== p2) { erro.textContent = 'As duas palavras-passe não são iguais.'; return; }
    try {
      await mudarPalavraPasse(p1);
      irPara(zona, 'relatos');
    } catch (e) { erro.textContent = mensagemErro(e); }
  });
}

/* ---------- Relatos ---------- */

const FILTROS = [['abertos', 'Por tratar e em curso'], ['resolvido', 'Resolvidos'], ['arquivado', 'Arquivados'], ['todos', 'Todos']];

async function secaoRelatos(alvo) {
  const filtro = { abertos: '&estado=in.(por_tratar,em_curso)', resolvido: '&estado=eq.resolvido', arquivado: '&estado=eq.arquivado', todos: '' }[filtroRelatos];
  alvo.innerHTML = `
    <div class="mf-camadas" role="group" aria-label="Mostrar">${FILTROS.map(([id, nome]) => `<button type="button" class="mf-cam" data-filtro="${id}" aria-pressed="${id === filtroRelatos}">${nome}</button>`).join('')}</div>
    <div data-lista><p class="nota">A carregar…</p></div>`;
  alvo.querySelectorAll('[data-filtro]').forEach((b) => b.addEventListener('click', () => { filtroRelatos = b.dataset.filtro; secaoRelatos(alvo); }));
  const lista = alvo.querySelector('[data-lista]');
  let relatos;
  try {
    relatos = await api(`/rest/v1/relatos?select=*&order=criado_em.desc&limit=200${filtro}`);
  } catch (e) { lista.innerHTML = `<p class="rel-erro-msg">${esc(mensagemErro(e))}</p>`; return; }
  if (!relatos.length) { lista.innerHTML = '<p class="nota">Não há relatos aqui.</p>'; return; }
  lista.innerHTML = `<ul class="adm-lista">${relatos.map(cartaoRelato).join('')}</ul>`;
  lista.querySelectorAll('[data-relato]').forEach((el) => ligarRelato(el, relatos.find((r) => r.id === el.dataset.relato), () => secaoRelatos(alvo)));
}

function cartaoRelato(r) {
  const mapa = Number.isFinite(r.lat) ? `https://www.google.com/maps/search/?api=1&query=${r.lat.toFixed(6)},${r.lon.toFixed(6)}` : '';
  const tel = r.contacto && /^[+\d\s]{9,}$/.test(r.contacto.trim()) ? `<a href="tel:${paraTel(r.contacto)}">${esc(r.contacto)}</a>` : esc(r.contacto || '');
  return `
    <li class="adm-c" data-relato="${esc(r.id)}">
      <p class="adm-c-cab"><b>${esc(nomeCategoria(r.categoria))}</b><span class="rel-e rel-${esc(r.estado)}">${esc(ESTADOS[r.estado] || r.estado)}</span></p>
      <p class="adm-c-m">${quando(Date.parse(r.criado_em))}${r.local_texto ? ` · ${esc(r.local_texto)}` : ''}</p>
      <p class="adm-c-d">${esc(r.descricao)}</p>
      ${r.nome || r.contacto ? `<p class="adm-c-m">${icon('pessoas')} ${esc(r.nome || 'Sem nome')}${r.contacto ? ` · ${tel}` : ''}</p>` : ''}
      <p class="adm-c-l">
        ${mapa ? `<a href="${mapa}" target="_blank" rel="noopener">${icon('pin')} Ver no mapa (${r.lat.toFixed(5)}, ${r.lon.toFixed(5)})</a>` : ''}
        ${r.foto ? `<button type="button" class="av-repor" data-ver-foto>${icon('external')} Ver a fotografia</button>` : ''}
      </p>
      <div class="adm-foto" data-foto hidden></div>
      <div class="adm-editar">
        <label class="fld"><span class="fld-r">Estado</span>
          <select data-estado>${Object.entries(ESTADOS).map(([id, nome]) => `<option value="${id}"${id === r.estado ? ' selected' : ''}>${nome}</option>`).join('')}</select>
        </label>
        <label class="fld"><span class="fld-r">Nota interna</span><span class="fld-a">Só os administradores a veem.</span><textarea rows="2" maxlength="2000" data-nota>${esc(r.nota || '')}</textarea></label>
        <p class="adm-acoes"><button type="button" class="av-b av-b1 adm-b" data-guardar>${icon('check')}<span>Guardar</span></button><button type="button" class="adm-apagar" data-apagar>${icon('lixo')} Apagar</button></p>
        <p class="mapa-msg" aria-live="polite" data-msg></p>
      </div>
    </li>`;
}

function ligarRelato(el, r, recarregar) {
  const msg = el.querySelector('[data-msg]');
  el.querySelector('[data-ver-foto]')?.addEventListener('click', async (ev) => {
    const caixa = el.querySelector('[data-foto]');
    try {
      const url = await enderecoFoto(r.foto, await tokenValido());
      caixa.innerHTML = `<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="Fotografia do relato"></a>`;
      caixa.hidden = false;
      ev.currentTarget.hidden = true;
    } catch (e) { msg.textContent = `Não foi possível abrir a fotografia: ${mensagemErro(e)}`; }
  });
  el.querySelector('[data-guardar]').addEventListener('click', async () => {
    try {
      await api(`/rest/v1/relatos?id=eq.${r.id}`, { metodo: 'PATCH', corpo: { estado: el.querySelector('[data-estado]').value, nota: el.querySelector('[data-nota]').value.trim() || null }, cabecalhos: { Prefer: 'return=minimal' } });
      msg.textContent = 'Guardado.';
    } catch (e) { msg.textContent = mensagemErro(e); }
  });
  el.querySelector('[data-apagar]').addEventListener('click', async () => {
    if (!window.confirm('Apagar este relato e a fotografia? Não se pode desfazer.')) return;
    try {
      if (r.foto) await api(`/storage/v1/object/fotos/${r.foto}`, { metodo: 'DELETE' }).catch(() => {});
      await api(`/rest/v1/relatos?id=eq.${r.id}`, { metodo: 'DELETE', cabecalhos: { Prefer: 'return=minimal' } });
      recarregar();
    } catch (e) { msg.textContent = mensagemErro(e); }
  });
}

/* ---------- Sugestões ---------- */

async function secaoSugestoes(alvo) {
  alvo.innerHTML = '<p class="nota">A carregar…</p>';
  let sugestoes;
  try {
    sugestoes = await api('/rest/v1/sugestoes?select=*&order=criado_em.desc&limit=300');
  } catch (e) { alvo.innerHTML = `<p class="rel-erro-msg">${esc(mensagemErro(e))}</p>`; return; }
  const porDecidir = sugestoes.filter((s) => s.estado === 'em_analise');
  const decididas = sugestoes.filter((s) => s.estado !== 'em_analise');
  const cartao = (s) => `
    <li class="adm-c" data-sug="${esc(s.id)}">
      <p class="adm-c-cab"><span class="rel-e sug-${esc(s.estado)}">${ESTADOS_SUG[s.estado]}</span><span class="adm-c-m">${quando(Date.parse(s.criado_em))}</span></p>
      <p class="adm-c-d">${esc(s.texto)}</p>
      <label class="fld"><span class="fld-r">Resposta (opcional, pública)</span><textarea rows="2" maxlength="1000" data-resposta>${esc(s.resposta || '')}</textarea></label>
      <p class="adm-acoes">
        <button type="button" class="av-b av-b1 adm-b" data-decidir="aprovada">${icon('check')}<span>Aprovar</span></button>
        <button type="button" class="av-b av-b2 adm-b" data-decidir="nao_aprovada">${icon('close')}<span>Não aprovar</span></button>
        <button type="button" class="adm-apagar" data-apagar>${icon('lixo')} Apagar</button>
      </p>
      <p class="mapa-msg" aria-live="polite" data-msg></p>
    </li>`;
  alvo.innerHTML = `
    <section aria-labelledby="adm-sug-1"><h2 class="sh" id="adm-sug-1">Por decidir (${porDecidir.length})</h2>
      ${porDecidir.length ? `<ul class="adm-lista">${porDecidir.map(cartao).join('')}</ul>` : '<p class="nota">Não há sugestões por decidir.</p>'}</section>
    <section class="guia-sec" aria-labelledby="adm-sug-2"><h2 class="sh" id="adm-sug-2">Decididas (${decididas.length})</h2>
      <p class="nota">Estas aparecem na página das sugestões, sem o nome de quem as fez.</p>
      ${decididas.length ? `<ul class="adm-lista">${decididas.map(cartao).join('')}</ul>` : ''}</section>`;
  alvo.querySelectorAll('[data-sug]').forEach((el) => {
    const id = el.dataset.sug;
    const msg = el.querySelector('[data-msg]');
    el.querySelectorAll('[data-decidir]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await api(`/rest/v1/sugestoes?id=eq.${id}`, { metodo: 'PATCH', corpo: { estado: b.dataset.decidir, resposta: el.querySelector('[data-resposta]').value.trim() || null, decidido_em: new Date().toISOString() }, cabecalhos: { Prefer: 'return=minimal' } });
        secaoSugestoes(alvo);
      } catch (e) { msg.textContent = mensagemErro(e); }
    }));
    el.querySelector('[data-apagar]').addEventListener('click', async () => {
      if (!window.confirm('Apagar esta sugestão? Não se pode desfazer.')) return;
      try {
        await api(`/rest/v1/sugestoes?id=eq.${id}`, { metodo: 'DELETE', cabecalhos: { Prefer: 'return=minimal' } });
        secaoSugestoes(alvo);
      } catch (e) { msg.textContent = mensagemErro(e); }
    });
  });
}

/* ---------- Estradas cortadas ---------- */

const fmtLocal = (iso) => (iso ? quando(Date.parse(iso)) : '');

async function secaoCortes(alvo) {
  carregarMapa();
  alvo.innerHTML = `
    <section aria-labelledby="adm-c-novo">
      <h2 class="sh" id="adm-c-novo">Indicar uma estrada cortada</h2>
      <p class="nota">Aparece a todos no Mapa da freguesia. Toque no mapa para marcar o sítio; toque mais vezes para marcar o troço cortado.</p>
      <form class="adm-form" data-corte novalidate>
        <label class="fld"><span class="fld-r">Título</span><input type="text" maxlength="140" required placeholder="Por exemplo: Rua do Carmo cortada" data-titulo></label>
        <label class="fld"><span class="fld-r">Descrição (opcional)</span><textarea rows="2" maxlength="1000" placeholder="Porquê e por onde ir em alternativa." data-desc></textarea></label>
        <label class="fld"><span class="fld-r">Até quando (opcional)</span><span class="fld-a">Vazio: até a dar como terminada.</span><input type="datetime-local" data-fim></label>
        <div class="mapa mapa-rel" data-mapa>
          <div class="mapa-mosaicos" data-mosaicos></div>
          <div class="mapa-marcas" data-marcas></div>
          <div class="mapa-ctl">
            <button type="button" data-zoom="1" aria-label="Aproximar">${icon('mais')}</button>
            <button type="button" data-zoom="-1" aria-label="Afastar">${icon('menos')}</button>
          </div>
          <a class="mapa-atr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
        </div>
        <p class="mapa-msg" aria-live="polite" data-pontos-txt>Ainda sem sítio marcado.</p>
        <button type="button" class="av-repor" data-limpar>Apagar os pontos marcados</button>
        <p class="rel-erro-msg" role="alert" data-erro></p>
        <button type="submit" class="av-b av-b1">${icon('alert')}<span>Publicar a estrada cortada</span></button>
      </form>
    </section>
    <section class="guia-sec" aria-labelledby="adm-c-lista"><h2 class="sh" id="adm-c-lista">Estradas indicadas</h2><div data-lista><p class="nota">A carregar…</p></div></section>`;

  const form = alvo.querySelector('[data-corte]');
  const txt = alvo.querySelector('[data-pontos-txt]');
  let pontos = [];
  const mapa = criarMapa(alvo.querySelector('[data-mapa]'), {
    aoTocar: (p) => { pontos.push([Number(p.lon.toFixed(6)), Number(p.lat.toFixed(6))]); desenhar(); },
  });
  const desenhar = () => {
    mapa.pinos(pontos.map(([lon, lat], i) => ({ lat, lon, classe: 'pino-corte', html: `<span>${i + 1}</span>` })));
    txt.textContent = pontos.length
      ? `${pontos.length === 1 ? '1 ponto marcado' : `${pontos.length} pontos marcados`}: ${ondeFica({ lat: pontos[0][1], lon: pontos[0][0] })}.`
      : 'Ainda sem sítio marcado.';
  };
  alvo.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => mapa.zoom(Number(b.dataset.zoom))));
  alvo.querySelector('[data-limpar]').addEventListener('click', () => { pontos = []; desenhar(); });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = alvo.querySelector('[data-erro]');
    const titulo = alvo.querySelector('[data-titulo]').value.trim();
    const fim = alvo.querySelector('[data-fim]').value;
    if (titulo.length < 3) { erro.textContent = 'Escreva um título.'; return; }
    if (!pontos.length) { erro.textContent = 'Marque o sítio no mapa.'; return; }
    try {
      await api('/rest/v1/cortes', { metodo: 'POST', corpo: { titulo, descricao: alvo.querySelector('[data-desc]').value.trim() || null, pontos, fim: fim ? new Date(fim).toISOString() : null }, cabecalhos: { Prefer: 'return=minimal' } });
      secaoCortes(alvo);
    } catch (e) { erro.textContent = mensagemErro(e); }
  });

  const lista = alvo.querySelector('[data-lista]');
  let cortes;
  try {
    cortes = await api('/rest/v1/cortes?select=*&order=criado_em.desc&limit=100');
  } catch (e) { lista.innerHTML = `<p class="rel-erro-msg">${esc(mensagemErro(e))}</p>`; return; }
  if (!cortes.length) { lista.innerHTML = '<p class="nota">Ainda não há estradas indicadas.</p>'; return; }
  const ativo = (c) => c.ativo && (!c.fim || Date.parse(c.fim) > Date.now());
  lista.innerHTML = `<ul class="adm-lista">${cortes.map((c) => `
    <li class="adm-c" data-c="${esc(c.id)}">
      <p class="adm-c-cab"><b>${esc(c.titulo)}</b><span class="rel-e ${ativo(c) ? 'rel-em_curso' : 'rel-arquivado'}">${ativo(c) ? 'Ativa' : 'Terminada'}</span></p>
      <p class="adm-c-m">Desde ${fmtLocal(c.inicio)}${c.fim ? ` · até ${fmtLocal(c.fim)}` : ''}</p>
      ${c.descricao ? `<p class="adm-c-d">${esc(c.descricao)}</p>` : ''}
      <p class="adm-acoes">
        <button type="button" class="av-b av-b2 adm-b" data-alternar>${ativo(c) ? `${icon('check')}<span>Dar como terminada</span>` : `${icon('alert')}<span>Voltar a ativar</span>`}</button>
        <button type="button" class="adm-apagar" data-apagar>${icon('lixo')} Apagar</button>
      </p>
      <p class="mapa-msg" aria-live="polite" data-msg></p>
    </li>`).join('')}</ul>`;
  lista.querySelectorAll('[data-c]').forEach((el) => {
    const c = cortes.find((x) => x.id === el.dataset.c);
    const msg = el.querySelector('[data-msg]');
    el.querySelector('[data-alternar]').addEventListener('click', async () => {
      try {
        const corpo = ativo(c) ? { ativo: false } : { ativo: true, fim: c.fim && Date.parse(c.fim) <= Date.now() ? null : c.fim };
        await api(`/rest/v1/cortes?id=eq.${c.id}`, { metodo: 'PATCH', corpo, cabecalhos: { Prefer: 'return=minimal' } });
        secaoCortes(alvo);
      } catch (e) { msg.textContent = mensagemErro(e); }
    });
    el.querySelector('[data-apagar]').addEventListener('click', async () => {
      if (!window.confirm('Apagar esta estrada cortada? Não se pode desfazer.')) return;
      try {
        await api(`/rest/v1/cortes?id=eq.${c.id}`, { metodo: 'DELETE', cabecalhos: { Prefer: 'return=minimal' } });
        secaoCortes(alvo);
      } catch (e) { msg.textContent = mensagemErro(e); }
    });
  });
}

/* ---------- Avisos da Unidade Local (notificações) ---------- */

async function secaoAvisos(alvo) {
  alvo.innerHTML = `
    <section aria-labelledby="adm-a-novo">
      <h2 class="sh" id="adm-a-novo">Enviar um aviso</h2>
      <p class="nota">Ao tocar em "Enviar o aviso", segue uma vez, como notificação, para todos os telemóveis com os "Avisos da Unidade Local" ligados (demora cerca de um minuto). Fica também 3 dias no início da app.</p>
      <div class="adm-envio" data-envio aria-live="polite"></div>
      <form class="adm-form" data-aviso novalidate>
        <label class="fld"><span class="fld-r">Título</span><input type="text" maxlength="80" required placeholder="Por exemplo: Estrada cortada em Cardosos" data-titulo></label>
        <label class="fld"><span class="fld-r">Mensagem</span><span class="fld-a">Curta e clara: o que se passa e o que fazer. Até 300 caracteres.</span><textarea rows="3" maxlength="300" required data-texto></textarea></label>
        <p class="rel-erro-msg" role="alert" data-erro></p>
        <button type="submit" class="av-b av-b1">${icon('mensagem')}<span>Enviar o aviso</span></button>
      </form>
    </section>
    <section class="guia-sec" aria-labelledby="adm-a-lista"><h2 class="sh" id="adm-a-lista">Avisos enviados</h2><div data-lista><p class="nota">A carregar…</p></div></section>`;

  alvo.querySelector('[data-aviso]').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = alvo.querySelector('[data-erro]');
    const titulo = alvo.querySelector('[data-titulo]').value.trim();
    const texto = alvo.querySelector('[data-texto]').value.trim();
    if (titulo.length < 3) { erro.textContent = 'Escreva um título.'; return; }
    if (texto.length < 3) { erro.textContent = 'Escreva a mensagem.'; return; }
    if (!window.confirm(`Enviar este aviso a todos os telemóveis com as notificações ligadas?\n\n${titulo}\n${texto}`)) return;
    try {
      await api('/rest/v1/avisos_unidade', { metodo: 'POST', corpo: { titulo, texto }, cabecalhos: { Prefer: 'return=minimal' } });
      secaoAvisos(alvo);
    } catch (e) {
      erro.textContent = e.status === 404 ? 'Falta preparar o servidor: corra supabase/notificacoes.sql no Supabase.' : mensagemErro(e);
    }
  });

  listaAvisos(alvo.querySelector('[data-lista]'), alvo.querySelector('[data-envio]'));
}

const PREPARAR = 'Falta preparar o servidor: corra supabase/notificacoes.sql no Supabase.';

// Quantos telemóveis recebem os avisos e como correu a última verificação (com o erro, se houve).
async function estadoEnvio(caixa) {
  if (!caixa?.isConnected) return;
  let e;
  try {
    e = await api('/rest/v1/rpc/push_estado_admin', { metodo: 'POST', corpo: {} });
  } catch { caixa.innerHTML = ''; return; }
  const n = (v) => Number(v) || 0;
  const u = e.ultima;
  const plural = (v, um, varios) => `${n(v)} ${n(v) === 1 ? um : varios}`;
  let erro = '';
  if (u && n(u.erros)) {
    const chave = /HTTP (401|403)/.test(u.ultimo_erro || '') ? ' A chave do segredo VAPID_PRIVATE_KEY no GitHub pode não corresponder à chave pública da app.' : '';
    erro = `<p class="adm-envio-erro">${plural(u.erros, 'envio falhou', 'envios falharam')} na última verificação${u.ultimo_erro ? ` (${esc(u.ultimo_erro)})` : ''}.${chave}</p>`;
  }
  caixa.innerHTML = `
    <p><b>${plural(e.unidade, 'telemóvel recebe', 'telemóveis recebem')}</b> os avisos da Unidade Local${n(e.inscritos) !== n(e.unidade) ? ` (${plural(e.inscritos, 'tem', 'têm')} as notificações ligadas)` : ''}.</p>
    ${u ? `<p class="adm-c-m">Última verificação ${fmtLocal(u.em)}: ${plural(u.enviadas, 'notificação entregue', 'notificações entregues')} ao serviço de notificações.</p>` : '<p class="adm-c-m">Ainda não houve nenhuma verificação com esta versão.</p>'}
    ${erro}`;
}
let vigia = null; // volta a ver a lista enquanto há avisos a enviar

// A lista dos avisos, com o estado de cada um. Enquanto houver algum a enviar, atualiza-se
// sozinha de 10 em 10 segundos (durante 5 minutos, no máximo), sem tocar no que se está a escrever.
async function listaAvisos(lista, caixaEstado, tentativas = 30) {
  clearTimeout(vigia);
  estadoEnvio(caixaEstado);
  let avisos;
  try {
    avisos = await api('/rest/v1/avisos_unidade?select=*&order=criado_em.desc&limit=30');
  } catch (e) {
    lista.innerHTML = `<p class="rel-erro-msg">${esc(e.status === 404 ? PREPARAR : mensagemErro(e))}</p>`;
    return;
  }
  if (!lista.isConnected) return;
  if (!avisos.length) { lista.innerHTML = '<p class="nota">Ainda não foi enviado nenhum aviso.</p>'; return; }
  const telemoveis = (n) => `${n ?? 0} ${n === 1 ? 'telemóvel' : 'telemóveis'}`;
  lista.innerHTML = `<ul class="adm-lista">${avisos.map((a) => `
    <li class="adm-c" data-a="${esc(a.id)}">
      <p class="adm-c-cab"><b>${esc(a.titulo)}</b><span class="rel-e ${a.enviado_em ? 'rel-resolvido' : 'rel-por_tratar'}">${a.enviado_em ? 'Enviado' : 'A enviar…'}</span></p>
      <p class="adm-c-m">Escrito ${fmtLocal(a.criado_em)}${a.enviado_em ? ` · enviado ${fmtLocal(a.enviado_em)} para ${telemoveis(a.enviados)}` : ' · a enviar, demora cerca de um minuto'}</p>
      <p class="adm-c-d">${esc(a.texto)}</p>
      <p class="adm-acoes">
        ${a.enviado_em ? `<button type="button" class="av-b av-b2 adm-b" data-reenviar>${icon('mensagem')}<span>Reenviar</span></button>` : ''}
        <button type="button" class="adm-apagar" data-apagar>${icon('lixo')} ${a.enviado_em ? 'Apagar' : 'Cancelar e apagar'}</button>
      </p>
      <p class="mapa-msg" aria-live="polite" data-msg></p>
    </li>`).join('')}</ul>`;

  lista.querySelectorAll('[data-a]').forEach((el) => {
    const msg = el.querySelector('[data-msg]');
    el.querySelector('[data-reenviar]')?.addEventListener('click', async (ev) => {
      const botao = ev.currentTarget;
      if (!window.confirm('Enviar outra vez este aviso a todos os telemóveis com as notificações ligadas?')) return;
      botao.disabled = true;
      try {
        await api('/rest/v1/rpc/push_reenviar_aviso', { metodo: 'POST', corpo: { p_id: el.dataset.a } });
        listaAvisos(lista, caixaEstado);
      } catch (e) {
        botao.disabled = false;
        msg.textContent = e.status === 404 ? PREPARAR : mensagemErro(e);
      }
    });
    el.querySelector('[data-apagar]').addEventListener('click', async () => {
      if (!window.confirm('Apagar este aviso? Deixa de aparecer na app. As notificações já enviadas não se podem retirar.')) return;
      try {
        await api(`/rest/v1/avisos_unidade?id=eq.${el.dataset.a}`, { metodo: 'DELETE', cabecalhos: { Prefer: 'return=minimal' } });
        listaAvisos(lista, caixaEstado);
      } catch (e) { msg.textContent = mensagemErro(e); }
    });
  });

  if (avisos.some((a) => !a.enviado_em) && tentativas > 0) {
    vigia = setTimeout(() => { if (lista.isConnected) listaAvisos(lista, caixaEstado, tentativas - 1); }, 10000);
  }
}

/* ---------- Assistente: ligar, modelo, limite, voz e estatísticas ---------- */

const MODELOS = [
  ['claude-haiku-5-5', 'Haiku 5.5', 'Rápido e muito barato: cerca de 0,002 dólares por pergunta.'],
  ['claude-sonnet-5-5', 'Sonnet 5.5', 'Mais capaz: cerca de 0,02 a 0,04 dólares por pergunta.'],
  ['claude-opus-5-5', 'Opus 5.5', 'O mais capaz e mais lento: cerca de 0,01 a 0,08 dólares por pergunta.'],
];
const PREPARAR_ASS = 'Falta preparar o servidor: corra supabase/assistente.sql no Supabase e publique a função do assistente (ver "Assistente" no README).';
const numero = (v) => new Intl.NumberFormat('pt-PT', { notation: Number(v) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(Number(v) || 0);
const dolares = (v, casas = 2) => `${(Number(v) || 0).toLocaleString('pt-PT', { minimumFractionDigits: casas, maximumFractionDigits: casas })} $`;
const fmtDia = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });

// Um número com o seu nome (sem gráfico).
const azulejo = (rotulo, valor, detalhe = '') => `
  <div class="ast">
    <p class="ast-r">${rotulo}</p>
    <p class="ast-v">${valor}</p>
    ${detalhe ? `<p class="ast-d">${detalhe}</p>` : ''}
  </div>`;

// Barras das perguntas por dia: uma série, por isso sem legenda (o título diz o que é).
// Cada barra mostra o valor ao passar o rato ou com o teclado; a tabela escondida dá os números
// a quem usa leitor de ecrã.
function barrasDias(dias) {
  const hoje = new Date();
  const lista = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - i));
    const iso = d.toISOString().slice(0, 10);
    const x = dias.find((y) => String(y.dia).slice(0, 10) === iso) || {};
    lista.push({ iso, data: d, perguntas: Number(x.perguntas) || 0, voz: Number(x.por_voz) || 0, aberturas: Number(x.aberturas) || 0 });
  }
  const max = Math.max(1, ...lista.map((d) => d.perguntas));
  const topo = Math.max(1, Math.ceil(max / (max > 10 ? 5 : 1)) * (max > 10 ? 5 : 1));
  return `
    <figure class="asb">
      <figcaption class="asb-t">Perguntas por dia, nos últimos 14 dias</figcaption>
      <div class="asb-area">
        <span class="asb-eixo asb-eixo-max">${numero(topo)}</span>
        <span class="asb-eixo asb-eixo-zero">0</span>
        <div class="asb-barras">${lista.map((d) => `
          <div class="asb-col" tabindex="0" role="img" aria-label="${fmtDia.format(d.data)}: ${d.perguntas} ${d.perguntas === 1 ? 'pergunta' : 'perguntas'}, ${d.voz} por voz" data-dica="${fmtDia.format(d.data)} · ${d.perguntas} ${d.perguntas === 1 ? 'pergunta' : 'perguntas'}${d.voz ? ` (${d.voz} por voz)` : ''}">
            <span class="asb-b" style="height:${d.perguntas ? Math.max(2, (d.perguntas / topo) * 100) : 0}%"></span>
          </div>`).join('')}
        </div>
      </div>
      <div class="asb-x"><span>${fmtDia.format(lista[0].data)}</span><span>${fmtDia.format(lista[7].data)}</span><span>Hoje</span></div>
      <table class="vh"><caption>Perguntas por dia</caption><tr><th>Dia</th><th>Perguntas</th><th>Por voz</th><th>Aberturas</th></tr>
        ${lista.map((d) => `<tr><td>${fmtDia.format(d.data)}</td><td>${d.perguntas}</td><td>${d.voz}</td><td>${d.aberturas}</td></tr>`).join('')}
      </table>
    </figure>`;
}

async function secaoAssistente(alvo) {
  alvo.innerHTML = '<p class="nota">A carregar…</p>';
  let p;
  try {
    p = await api('/rest/v1/rpc/assistente_painel', { metodo: 'POST', corpo: {} });
  } catch (e) {
    alvo.innerHTML = `<p class="rel-erro-msg">${esc(e.status === 404 ? PREPARAR_ASS : mensagemErro(e))}</p>`;
    return;
  }
  const d = p.definicoes || {};
  const mesAtual = new Date().toISOString().slice(0, 7);
  const m = (p.meses || []).find((x) => x.mes === mesAtual) || {};
  const anteriores = (p.meses || []).filter((x) => x.mes !== mesAtual);
  const gasto = Number(m.custo) || 0;
  const limite = Number(d.limite_mensal) || 0;
  const parte = limite > 0 ? Math.min(1, gasto / limite) : 0;
  const nivel = parte >= 0.9 ? 'perigo' : parte >= 0.75 ? 'atencao' : 'ok';
  const perguntas = Number(m.perguntas) || 0;
  const voz = Number(m.por_voz) || 0;

  alvo.innerHTML = `
    <section aria-labelledby="adm-as-def">
      <h2 class="sh" id="adm-as-def">Definições</h2>
      <p class="adm-as-estado ${d.ativo ? 'ligado' : 'desligado'}">${icon(d.ativo ? 'check' : 'info')}<span>${d.ativo ? 'O assistente está ligado: aparece no menu e no início da app.' : 'O assistente está desligado: não aparece na app.'}</span></p>
      <form class="adm-form" data-ass-def novalidate>
        <label class="op adm-op"><input type="checkbox" data-ativo${d.ativo ? ' checked' : ''}><span class="op-txt"><span class="op-t">Assistente ligado</span><span class="op-d">Desligue-o se as respostas não estiverem boas ou para parar os gastos.</span></span></label>
        <label class="op adm-op"><input type="checkbox" data-voz${d.voz ? ' checked' : ''}><span class="op-txt"><span class="op-t">Perguntas e respostas por voz</span><span class="op-d">Ditar a pergunta e ouvir a resposta, com a voz do telemóvel. Sem custo extra.</span></span></label>
        <fieldset class="adm-modelos"><legend class="fld-r">Modelo</legend>
          ${MODELOS.map(([id, nome, desc]) => `<label class="op adm-op"><input type="radio" name="modelo" value="${id}"${d.modelo === id ? ' checked' : ''}><span class="op-txt"><span class="op-t">${nome}</span><span class="op-d">${desc}</span></span></label>`).join('')}
        </fieldset>
        <label class="fld"><span class="fld-r">Limite de gastos por mês (dólares)</span><span class="fld-a">Ao chegar ao limite, o assistente para até ao mês seguinte. Ponha também um limite na consola da Anthropic.</span><input type="number" min="0" max="1000" step="1" inputmode="decimal" value="${limite}" data-limite></label>
        <label class="fld"><span class="fld-r">Perguntas por pessoa, por hora</span><input type="number" min="1" max="500" step="1" inputmode="numeric" value="${Number(d.por_hora) || 20}" data-por-hora></label>
        <label class="fld"><span class="fld-r">Perguntas de toda a gente, por hora</span><input type="number" min="1" max="10000" step="1" inputmode="numeric" value="${Number(d.global_hora) || 300}" data-global-hora></label>
        <p class="rel-erro-msg" role="alert" data-erro></p>
        <button type="submit" class="av-b av-b1">${icon('check')}<span>Guardar as definições</span></button>
        <p class="mapa-msg" aria-live="polite" data-ok></p>
      </form>
    </section>

    <section class="guia-sec" aria-labelledby="adm-as-mes">
      <h2 class="sh" id="adm-as-mes">Este mês</h2>
      <div class="asm">
        <p class="asm-r">Gasto</p>
        <p class="asm-v">${dolares(gasto)} <span>de ${dolares(limite)}</span></p>
        <div class="asm-pista" role="meter" aria-valuemin="0" aria-valuemax="${limite}" aria-valuenow="${gasto.toFixed(2)}" aria-label="Gasto do mês"><span class="asm-fill asm-${nivel}" style="width:${(parte * 100).toFixed(1)}%"></span></div>
        <p class="ast-d">${perguntas ? `Cerca de ${dolares(gasto / perguntas, 4)} por pergunta.` : 'Ainda sem perguntas este mês.'}${nivel !== 'ok' ? ` ${icon('alert')} ${nivel === 'perigo' ? 'Quase no limite.' : 'Mais de três quartos do limite.'}` : ''}</p>
      </div>
      <div class="asts">
        ${azulejo('Perguntas respondidas', numero(perguntas), perguntas ? `${numero(voz)} por voz · ${numero(perguntas - voz)} por escrito` : '')}
        ${azulejo('Aberturas do ecrã', numero(m.aberturas))}
        ${azulejo('Respostas ouvidas', numero(m.ouvidas))}
        ${azulejo('Toques nas ligações', numero(m.ligacoes), 'Para ecrãs da app')}
        ${azulejo('Toques nos telefones', numero(m.telefones), 'Números sugeridos')}
        ${azulejo('Emergências', numero(m.emergencias), 'Respostas que mandaram ligar 112')}
        ${azulejo('Recusadas por limite', numero(m.limites), 'Pessoa, hora ou mês')}
        ${azulejo('Erros', numero(m.erros))}
      </div>
      ${barrasDias(p.dias || [])}
    </section>

    ${anteriores.length ? `
    <section class="guia-sec" aria-labelledby="adm-as-ant">
      <h2 class="sh" id="adm-as-ant">Meses anteriores</h2>
      <table class="adm-tab">
        <thead><tr><th scope="col">Mês</th><th scope="col">Perguntas</th><th scope="col">Por voz</th><th scope="col">Gasto</th></tr></thead>
        <tbody>${anteriores.map((x) => `<tr><th scope="row">${esc(x.mes)}</th><td>${numero(x.perguntas)}</td><td>${numero(x.por_voz)}</td><td>${dolares(x.custo)}</td></tr>`).join('')}</tbody>
      </table>
    </section>` : ''}
    <p class="nota">As perguntas e as respostas não são guardadas: só estas contagens. Os valores em dólares são uma estimativa a partir dos preços da Anthropic; a fatura certa está na consola da Anthropic.</p>`;

  alvo.querySelector('[data-ass-def]').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    const erro = f.querySelector('[data-erro]');
    const ok = f.querySelector('[data-ok]');
    erro.textContent = '';
    ok.textContent = '';
    const limiteNovo = Number(f.querySelector('[data-limite]').value);
    const porHora = Number(f.querySelector('[data-por-hora]').value);
    const globalHora = Number(f.querySelector('[data-global-hora]').value);
    if (!(limiteNovo >= 0 && limiteNovo <= 1000)) { erro.textContent = 'O limite tem de estar entre 0 e 1000 dólares.'; return; }
    if (!(porHora >= 1 && porHora <= 500) || !(globalHora >= 1 && globalHora <= 10000)) { erro.textContent = 'Os limites por hora têm de ser números positivos.'; return; }
    const ativo = f.querySelector('[data-ativo]').checked;
    if (ativo && !d.ativo && !window.confirm('Ligar o assistente? Passa a aparecer a todos na app.')) return;
    try {
      await api('/rest/v1/rpc/assistente_definir', {
        metodo: 'POST',
        corpo: {
          p_ativo: ativo, p_modelo: f.querySelector('input[name="modelo"]:checked')?.value || d.modelo,
          p_limite: limiteNovo, p_voz: f.querySelector('[data-voz]').checked, p_por_hora: porHora, p_global_hora: globalHora,
        },
      });
      await secaoAssistente(alvo);
      alvo.querySelector('[data-ok]').textContent = 'Definições guardadas. A app atualiza-se da próxima vez que for aberta.';
    } catch (e) { erro.textContent = mensagemErro(e); }
  });
}
