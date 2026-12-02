// Arranque da app: navegação, menu lateral, cor da barra do sistema e modo offline.

import { resolver } from './screens.js';
import { carregarConteudo } from './conteudo.js';
import { iniciarInstalacao, atualizar as atualizarInstalacao, instalar, dispensar, fecharGuia } from './install.js';
import { lerLigacaoDoEmail, sessao } from './servidor.js';
import { enviarFila } from './relatos.js';
import { verificarPrivacidade } from './autorizacoes.js';
import { sincronizarNotificacoes, oferecerNotificacoes } from './notificacoes.js';
import { assistenteAtivo, atualizarEstadoAssistente } from './assistente.js';

const $ = (seletor) => document.querySelector(seletor);
const view = $('#view');
const menu = $('#menu');
const botaoMenu = $('#btn-menu');
const barra = $('.bar');
const metaTema = $('meta[name="theme-color"]');
const computador = matchMedia('(min-width: 900px)');

const AZUL_NOITE = '#0A2F5C';
const NOME = 'Proteção Civil Caranguejeira';

let temaPagina = '#0B57A4';
let jaNavegou = false;
let ecraAtual = null;

function definirTema(cor) {
  metaTema.setAttribute('content', cor);
}

/* ---------- Navegação (#/kit, #/agir/sismo, ...) ---------- */

function rotaAtual() {
  const caminho = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [nome = '', sub = ''] = caminho.split('/');
  return { nome, sub: decodeURIComponent(sub) };
}

// `manter`: volta a desenhar o mesmo ecrã com dados novos, sem mudar a posição nem o foco.
function mostrar({ manter = false } = {}) {
  let { nome, sub } = rotaAtual();
  let ecra = resolver(nome, sub);
  if (!ecra) {
    history.replaceState(null, '', `${location.pathname}${location.search}#/`);
    nome = '';
    ecra = resolver('', '');
  }

  view.innerHTML = ecra.html;
  ecraAtual = ecra;
  if (ecra.montar) ecra.montar(view);
  document.title = ecra.title ? `${ecra.title} · ${NOME}` : NOME;
  temaPagina = ecra.theme;
  if (!menuAberto()) definirTema(temaPagina);

  menu.querySelectorAll('a.n').forEach((a) => {
    // Um item pode servir várias páginas com separadores (data-rotas="kit mochila carro").
    const alvos = (a.dataset.rotas || a.getAttribute('href').replace(/^#\/?/, '').split('/')[0]).split(' ');
    if (alvos.includes(nome)) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  document.querySelectorAll('.btn-ass').forEach((a) => {
    if (nome === 'assistente') a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  atualizarInstalacao();
  if (manter) return;
  window.scrollTo(0, 0);
  if (jaNavegou) view.focus({ preventScroll: true });
  jaNavegou = true;
  // Na primeira vez que a app abre: o aviso sobre os dados, para aceitar; depois, a pergunta
  // sobre os avisos no telemóvel.
  verificarPrivacidade(nome);
  oferecerNotificacoes(nome);
}
window.addEventListener('pcc:privacidade', () => oferecerNotificacoes(rotaAtual().nome));

// Ecrãs com dados do IPMA: voltam a desenhar-se quando chegam dados novos,
// quando a rede volta e quando a app volta a ficar visível (pode ter ficado aberta desde ontem).
function atualizarDados() {
  if (ecraAtual?.dinamico) mostrar({ manter: true });
}
window.addEventListener('pcc:dados', atualizarDados);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') atualizarDados();
});

/* ---------- Menu lateral ---------- */

const menuAberto = () => document.body.classList.contains('menu-open');

// "Fechar" aparece exatamente onde estava "Menu". Um duplo toque abria e fechava logo
// o menu, por isso ignoramos o toque contrário durante um instante.
const PAUSA_TOQUE = 400;
let ultimaMudanca = -Infinity;
const toqueRepetido = () => performance.now() - ultimaMudanca < PAUSA_TOQUE;

function sincronizarMenu() {
  const aberto = menuAberto();
  const sobreposto = !computador.matches; // no computador o menu está sempre visível
  menu.inert = sobreposto && !aberto;
  view.inert = sobreposto && aberto;
  barra.inert = sobreposto && aberto;
  botaoMenu.setAttribute('aria-expanded', String(aberto));
}

function abrirMenu() {
  if (computador.matches || menuAberto()) return;
  ultimaMudanca = performance.now();
  document.body.classList.add('menu-open');
  sincronizarMenu();
  definirTema(AZUL_NOITE);
  (menu.querySelector('[aria-current="page"]') || menu.querySelector('a.n')).focus();
}

function fecharMenu({ focar = true } = {}) {
  if (!menuAberto()) return;
  ultimaMudanca = performance.now();
  document.body.classList.remove('menu-open');
  sincronizarMenu();
  definirTema(temaPagina);
  if (focar) botaoMenu.focus();
}

computador.addEventListener('change', () => {
  document.body.classList.remove('menu-open');
  sincronizarMenu();
  definirTema(temaPagina);
});

/* ---------- Toques e teclado ---------- */

document.addEventListener('click', (e) => {
  const alvo = e.target.closest('[data-action]');
  if (alvo) {
    switch (alvo.dataset.action) {
      case 'open-menu': if (!toqueRepetido()) abrirMenu(); break;
      case 'close-menu': if (!toqueRepetido()) fecharMenu(); break;
      case 'install': fecharMenu({ focar: false }); instalar(); break;
      case 'dismiss-install': dispensar(); break;
      case 'close-sheet': fecharGuia(); break;
      default: break;
    }
    return;
  }
  if (e.target.closest('#menu a') && menuAberto()) fecharMenu({ focar: false });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuAberto()) fecharMenu();
});

/* ---------- Sem rede ---------- */

function atualizarRede() {
  document.documentElement.classList.toggle('offline', !navigator.onLine);
}
// Quando a rede volta, envia os relatos que ficaram à espera no telemóvel.
window.addEventListener('online', () => { atualizarRede(); atualizarDados(); enviarFila(); });
window.addEventListener('offline', atualizarRede);

/* ---------- Funcionar sem internet (service worker) ---------- */

const origemSegura = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && origemSegura) {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* a app funciona na mesma */ });
  // Toque numa notificação com a app já aberta: o service worker pede para abrir o ecrã certo.
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.tipo === 'abrir' && /^#\//.test(e.data.rota || '')) location.hash = e.data.rota;
  });
}

/* ---------- Arranque ---------- */

// Ligações dos emails de convite e de nova palavra-passe: a sessão vem no endereço, antes da
// rota normal. Troca-se logo pela página de administração, para o token não ficar à vista.
const rotaDoEmail = lerLigacaoDoEmail();
if (rotaDoEmail) history.replaceState(null, '', `${location.pathname}${location.search}${rotaDoEmail}`);

// O item "Administração" do menu só aparece com uma sessão aberta.
const itemAdmin = menu.querySelector('[data-admin]');
const mostrarItemAdmin = () => { if (itemAdmin) itemAdmin.hidden = !sessao(); };
window.addEventListener('pcc:sessao', mostrarItemAdmin);

// O assistente (no menu e o botão redondo ao lado do 112) só aparece quando os administradores
// o ligaram.
const mostrarItemAssistente = () => {
  document.querySelectorAll('[data-assistente]').forEach((el) => { el.hidden = !assistenteAtivo(); });
};

iniciarInstalacao();
atualizarRede();
sincronizarMenu();
mostrarItemAdmin();
mostrarItemAssistente();

// O conteúdo editável (kit, contactos, guias, textos) carrega antes do primeiro ecrã.
carregarConteudo()
  .then(() => {
    window.addEventListener('hashchange', mostrar);
    mostrar();
    enviarFila();
    sincronizarNotificacoes();
    atualizarEstadoAssistente().then((mudou) => {
      if (!mudou) return;
      mostrarItemAssistente();
      mostrar({ manter: true });
    });
  })
  .catch(() => {
    view.innerHTML = `
      <div class="wrap pbody">
        <div class="soon">
          <h1 class="soon-k">Não foi possível abrir a app</h1>
          <p class="soon-t">Verifique a ligação à internet e volte a abrir a app.</p>
        </div>
        <p class="hint">Em caso de emergência, ligue <a href="tel:112">112</a>.</p>
      </div>`;
  });
