// Aviso de privacidade e pedidos de autorização.
// - Na primeira vez que a app abre, um aviso curto sobre os dados, para aceitar.
// - Antes de abrir a câmara pela primeira vez, e antes de usar a localização para a enviar
//   (Avisar a família, relatos, denúncia ao SEPNA), a app explica para que é e pergunta.
//   Depois, o telemóvel faz o seu próprio pedido, quando é preciso.
// As respostas ficam guardadas só neste telemóvel.

import { conteudo, esc } from './conteudo.js';
import { icon } from './icons.js';
import { ler, guardar } from './store.js';

// Subir este número quando o aviso mudar de forma que seja preciso aceitar outra vez.
const VERSAO_AVISO = 1;
const CH_AVISO = 'privacidade-aceite';
const CH_CAMARA = 'autorizacao-camara';
const CH_LOCAL = 'autorizacao-localizacao';

let folha = null;
let bloqueada = false; // o aviso de privacidade não fecha com Esc nem com um toque fora
let aoEscolher = null;

function criarFolha() {
  if (folha) return folha;
  folha = document.createElement('dialog');
  folha.className = 'sheet perm';
  folha.setAttribute('aria-labelledby', 'perm-t');
  document.body.append(folha);
  folha.addEventListener('click', (e) => {
    const b = e.target.closest('[data-valor]');
    if (b) { escolher(b.dataset.valor); return; }
    if (e.target.closest('a[href^="#/"]')) { escolher('ler'); return; }
    // Um toque fora da folha (no fundo escuro) é o mesmo que "Agora não".
    if (e.target === folha && !bloqueada) {
      const r = folha.getBoundingClientRect();
      const dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!dentro) escolher('nao');
    }
  });
  folha.addEventListener('cancel', (e) => {
    if (bloqueada) e.preventDefault();
    else { e.preventDefault(); escolher('nao'); }
  });
  // O navegador pode fechar a folha sozinho (o botão "voltar" do Android, ou Esc logo ao abrir).
  // Uma pergunta fica como "Agora não"; o aviso de privacidade volta no ecrã seguinte.
  folha.addEventListener('close', () => {
    if (!aoEscolher) return;
    const fn = aoEscolher;
    const eraAviso = bloqueada;
    aoEscolher = null;
    bloqueada = false;
    if (!eraAviso) fn('nao');
  });
  return folha;
}

// A escolha corre logo dentro do toque: assim o navegador deixa abrir a câmara a seguir.
function escolher(valor) {
  const fn = aoEscolher;
  aoEscolher = null;
  bloqueada = false;
  if (folha?.open) folha.close();
  fn?.(valor);
}

// Também usada por notificacoes.js (pergunta se quer receber avisos).
export function perguntar(html, fn, { bloquear = false } = {}) {
  const d = criarFolha();
  if (d.open) return;
  d.innerHTML = html;
  bloqueada = bloquear;
  aoEscolher = fn;
  d.showModal();
  d.querySelector('[data-valor="sim"]')?.focus();
}

const pontos = (lista) => `<ul class="perm-l">${lista.filter(Boolean).map((p) => `<li>${icon('check')}<span>${esc(p)}</span></li>`).join('')}</ul>`;

/* ---------- Aviso de privacidade (primeira vez que a app abre) ---------- */

const AVISO_BASE = {
  titulo: 'Os seus dados',
  texto: 'Antes de começar, saiba o que acontece aos seus dados nesta app.',
  pontos: [
    'O kit, o plano da família e as suas escolhas ficam só neste telemóvel.',
    'A localização e a câmara só são usadas quando toca num botão que as usa. A app pergunta antes da primeira vez.',
    'Os relatos e as fotografias que enviar só são vistos pelos administradores da Unidade Local e ficam guardados até um administrador os apagar.',
  ],
};

export const privacidadeAceite = () => (ler(CH_AVISO, null)?.versao || 0) >= VERSAO_AVISO;

export function aceitarPrivacidade() {
  guardar(CH_AVISO, { versao: VERSAO_AVISO, em: new Date().toISOString() });
}

let voltarPara = '';

// Chamado depois de cada mudança de ecrã. Na página da privacidade não aparece: lá há um
// botão "Aceitar" no fim, e depois volta-se ao ecrã de onde se veio.
export function verificarPrivacidade(rota) {
  if (privacidadeAceite() || rota === 'privacidade') return;
  const a = { ...AVISO_BASE, ...(conteudo.textos?.privacidade?.aviso || {}) };
  const lista = Array.isArray(a.pontos) && a.pontos.length ? a.pontos : AVISO_BASE.pontos;
  perguntar(`
    <h2 class="sheet-t" id="perm-t">${esc(a.titulo || AVISO_BASE.titulo)}</h2>
    ${a.texto ? `<p class="sheet-d">${esc(a.texto)}</p>` : ''}
    ${pontos(lista)}
    <p class="perm-mais"><a href="#/privacidade">Ler tudo sobre os seus dados</a></p>
    <button class="btn btn-primary" type="button" data-valor="sim">Aceitar e continuar</button>
    <p class="perm-112">Em caso de emergência, <a href="tel:112">ligue 112</a>.</p>`, (v) => {
    if (v === 'sim') { aceitarPrivacidade(); avisarAceite(); } else if (v === 'ler') voltarPara = location.hash;
  }, { bloquear: true });
}

// Depois de aceitar, a app pode fazer a pergunta seguinte (receber avisos no telemóvel).
const avisarAceite = () => setTimeout(() => window.dispatchEvent(new CustomEvent('pcc:privacidade')), 350);

// Botão "Aceitar" no fim da página da privacidade.
export function voltarDepoisDeAceitar() {
  aceitarPrivacidade();
  const destino = voltarPara && !/^#\/?privacidade/.test(voltarPara) ? voltarPara : '#/';
  voltarPara = '';
  location.hash = destino;
  avisarAceite();
}

/* ---------- Câmara ---------- */

export const camaraAutorizada = () => ler(CH_CAMARA, false) === true;

// `abrir` corre dentro do toque em "Abrir a câmara", para o navegador a deixar abrir.
export function pedirCamara(abrir) {
  if (camaraAutorizada()) { abrir(); return; }
  perguntar(`
    <h2 class="sheet-t" id="perm-t">Usar a câmara</h2>
    <p class="sheet-d">Para tirar a fotografia, a app abre a câmara do telemóvel.</p>
    ${pontos([
      'A fotografia fica só no telemóvel até tocar em "Enviar à Unidade Local".',
      'A app escreve por cima a data, a hora e o local.',
      'Só os administradores da Unidade Local a veem.',
    ])}
    <button class="btn btn-primary" type="button" data-valor="sim">Permitir e abrir a câmara</button>
    <button class="btn btn-sec" type="button" data-valor="nao">Agora não</button>`, (v) => {
    if (v !== 'sim') return;
    guardar(CH_CAMARA, true);
    abrir();
  });
}

/* ---------- Microfone (ditar uma pergunta ao assistente) ---------- */

const CH_MICROFONE = 'autorizacao-microfone';
export const microfoneAutorizado = () => ler(CH_MICROFONE, false) === true;

// `ouvir` corre dentro do toque em "Permitir", para o navegador deixar usar o microfone.
export function pedirMicrofone(ouvir) {
  if (microfoneAutorizado()) { ouvir(); return; }
  perguntar(`
    <h2 class="sheet-t" id="perm-t">Usar o microfone</h2>
    <p class="sheet-d">Para ditar a pergunta, a app usa o reconhecimento de voz do telemóvel.</p>
    ${pontos([
      'O som pode ser enviado ao serviço de voz do telemóvel (Google ou Apple) para ser passado a texto.',
      'A app não grava nem guarda o som.',
      'A seguir, o telemóvel também pode pedir autorização.',
    ])}
    <button class="btn btn-primary" type="button" data-valor="sim">Permitir e ditar</button>
    <button class="btn btn-sec" type="button" data-valor="nao">Agora não</button>`, (v) => {
    if (v !== 'sim') return;
    guardar(CH_MICROFONE, true);
    ouvir();
  });
}

/* ---------- Localização ---------- */

const MOTIVOS = {
  avisar: {
    texto: 'Para pôr na mensagem onde está, a app pede a sua posição ao telemóvel.',
    pontos: ['A posição só sai do telemóvel na mensagem que enviar.', 'Não fica guardada na app.'],
  },
  relato: {
    texto: 'Para indicar onde é a situação, a app pede a sua posição ao telemóvel.',
    pontos: ['A posição só segue com o relato, quando tocar em "Enviar à Unidade Local".', 'Só os administradores da Unidade Local a veem.'],
  },
  sepna: {
    texto: 'Para juntar o sítio ao texto da denúncia, a app pede a sua posição ao telemóvel.',
    pontos: ['A posição fica só no texto, neste telemóvel. Só sai se enviar o texto à GNR.'],
  },
};

export const localizacaoAutorizada = () => ler(CH_LOCAL, false) === true;

// Antes de usar a localização para a enviar: explica e pergunta, só da primeira vez.
// `sim` corre quando a pessoa aceita (ou já tinha aceitado); `nao` quando diz "Agora não".
export function pedirLocalizacao(motivo, { sim, nao } = {}) {
  if (localizacaoAutorizada()) { sim?.(); return; }
  const m = MOTIVOS[motivo] || MOTIVOS.relato;
  perguntar(`
    <h2 class="sheet-t" id="perm-t">Usar a sua localização</h2>
    <p class="sheet-d">${esc(m.texto)}</p>
    ${pontos([...m.pontos, 'A seguir, o telemóvel também pode pedir autorização.'])}
    <button class="btn btn-primary" type="button" data-valor="sim">Permitir</button>
    <button class="btn btn-sec" type="button" data-valor="nao">Agora não</button>`, (v) => {
    if (v === 'sim') { guardar(CH_LOCAL, true); sim?.(); } else nao?.();
  });
}
