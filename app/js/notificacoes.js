// Notificações no telemóvel (Web Push): o ecrã para as ligar e escolher os temas, a inscrição
// no servidor e os avisos da Unidade Local mostrados no início da app.
//
// Quem envia é o GitHub Actions, de 10 em 10 minutos (scripts/push.mjs). Aqui, o telemóvel só
// pede a autorização, cria a inscrição no navegador e regista-a no Supabase
// (supabase/notificacoes.sql), com os temas escolhidos e os códigos dos relatos que enviou.
// No iPhone e no iPad, só funciona com a app instalada no ecrã principal (iOS 16.4 ou mais recente).

import { esc } from './conteudo.js';
import { icon } from './icons.js';
import { ler, guardar } from './store.js';
import { pedir, servidorConfigurado, semRede } from './servidor.js';
import { VAPID_PUBLICA } from './config.js';
import { emModoApp, ehIOS } from './install.js';
import { quando } from './ipma.js';
import { privacidadeAceite, perguntar } from './autorizacoes.js';

export const TEMAS = [
  { id: 'fogo', nome: 'Incêndio perto', desc: 'Um incêndio ativo a menos de 10 km de Caranguejeira.' },
  { id: 'ipma', nome: 'Avisos do IPMA', desc: 'Avisos amarelos, laranja e vermelhos para o distrito de Leiria: chuva, vento, trovoada, calor, frio, neve e nevoeiro.' },
  { id: 'chuva', nome: 'Chuva forte em Caranguejeira', desc: 'Quando a previsão indica chuva forte nas próximas 12 horas e ainda não há aviso do IPMA.' },
  { id: 'unidade', nome: 'Avisos da Unidade Local', desc: 'Mensagens da Unidade Local de Proteção Civil, por exemplo uma estrada cortada.' },
  { id: 'relato', nome: 'Os seus relatos', desc: 'Quando a Unidade Local começa a tratar ou resolve um relato que enviou.' },
];

const CH_TEMAS = 'push-temas';
const CH_ATIVAS = 'push-ativas';         // true: ligadas; false: a pessoa desligou; vazio: nunca escolheu
const CH_SINC = 'push-sincronizado';     // { corpo, em }: o que foi registado no servidor e quando
const CH_PERGUNTADO = 'push-perguntado'; // { navegador, app }: quando a app perguntou, em cada modo
const CH_AVISOS = 'avisos-unidade';
const DIA = 24 * 3600 * 1000;

export const notificacoesLigadas = () => ler(CH_ATIVAS, false) === true;
const temasEscolhidos = () => {
  const t = ler(CH_TEMAS, null);
  return Array.isArray(t) ? TEMAS.map((x) => x.id).filter((id) => t.includes(id)) : TEMAS.map((x) => x.id);
};
const codigosRelatos = () => (ler('relatos-meus', []) || []).map((m) => m?.id).filter(Boolean).slice(0, 100);

// O que este telemóvel consegue: 'ok', 'bloqueadas', 'ios-instalar', 'sem-suporte' ou 'indisponivel'.
export function suporte() {
  if (!servidorConfigurado() || !VAPID_PUBLICA) return 'indisponivel';
  const temPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!temPush) return ehIOS() && !emModoApp() ? 'ios-instalar' : 'sem-suporte';
  if (Notification.permission === 'denied') return 'bloqueadas';
  return 'ok';
}

function chaveBinaria(b64) {
  const s = atob(`${b64}${'='.repeat((4 - (b64.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function registo() {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) throw Object.assign(new Error('A app ainda está a preparar-se. Feche-a, volte a abri-la e tente outra vez.'), { codigo: 'sem-sw' });
  return reg;
}

async function inscricao(reg) {
  return (await reg.pushManager.getSubscription())
    || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBinaria(VAPID_PUBLICA) });
}

const corpoRegisto = (sub) => {
  const j = sub.toJSON();
  return { p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_temas: temasEscolhidos(), p_relatos: codigosRelatos() };
};

async function registar(sub) {
  const corpo = corpoRegisto(sub);
  await pedir('/rest/v1/rpc/push_registar', { metodo: 'POST', corpo });
  guardar(CH_SINC, { corpo: JSON.stringify(corpo), em: new Date().toISOString() });
}

export async function ativar() {
  const p = await Notification.requestPermission();
  if (p !== 'granted') throw Object.assign(new Error(p === 'denied' ? 'bloqueadas' : 'recusadas'), { codigo: p });
  const reg = await registo();
  const sub = await inscricao(reg);
  try {
    await registar(sub);
  } catch (e) {
    await sub.unsubscribe().catch(() => {});
    throw e;
  }
  guardar(CH_ATIVAS, true);
}

export async function desligar() {
  guardar(CH_ATIVAS, false);
  guardar(CH_SINC, null);
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => {});
  pedir('/rest/v1/rpc/push_remover', { metodo: 'POST', corpo: { p_endpoint: endpoint } }).catch(() => {});
}

// Ao abrir a app, depois de enviar um relato e ao abrir o ecrã das notificações:
// • se o telemóvel já autorizou as notificações e a pessoa não as desligou, ficam ligadas sem
//   mais perguntas;
// • mantém a inscrição do servidor igual à do telemóvel (o navegador pode trocá-la e os códigos
//   dos relatos mudam) e volta a registá-la uma vez por dia, para o servidor nunca a perder.
// Sem rede, fica para depois.
export async function sincronizarNotificacoes({ forcar = false } = {}) {
  if (suporte() !== 'ok' || Notification.permission !== 'granted' || !navigator.onLine) return;
  const estado = ler(CH_ATIVAS, null);
  if (estado === false) return; // a pessoa desligou-as nesta app
  try {
    const sub = await inscricao(await registo());
    const s = ler(CH_SINC, null);
    const emDia = s && typeof s === 'object' && s.corpo === JSON.stringify(corpoRegisto(sub)) && Date.now() - Date.parse(s.em) < DIA;
    if (estado === true && emDia && !forcar) return;
    await registar(sub);
    if (estado !== true) {
      guardar(CH_ATIVAS, true);
      window.dispatchEvent(new CustomEvent('pcc:dados'));
    }
  } catch { /* tenta outra vez da próxima vez */ }
}

/* ---------- Pergunta: receber avisos no telemóvel? ---------- */

// Na primeira vez que a app abre (depois do aviso de privacidade), e outra vez na primeira vez
// que é aberta pelo ícone do ecrã principal (no iPhone, só aí as notificações funcionam).
// O toque em "Ativar os avisos" é o que deixa o telemóvel mostrar o seu pedido de autorização.
const SEM_PERGUNTA = ['privacidade', 'notificacoes', 'aqui', 'admin', 'convite'];

export function oferecerNotificacoes(rota = '') {
  if (!privacidadeAceite() || SEM_PERGUNTA.includes(rota)) return;
  if (suporte() !== 'ok' || Notification.permission !== 'default' || ler(CH_ATIVAS, null) === false) return;
  const modo = emModoApp() ? 'app' : 'navegador';
  const feitas = ler(CH_PERGUNTADO, null) || {};
  if (feitas[modo]) return;
  guardar(CH_PERGUNTADO, { ...feitas, [modo]: new Date().toISOString() });
  perguntar(`
    <h2 class="sheet-t" id="perm-t">Receber avisos no telemóvel?</h2>
    <p class="sheet-d">A app avisa-o quando houver perigo na freguesia, mesmo fechada:</p>
    <ul class="perm-l">${[
      'Um incêndio a menos de 10 km de Caranguejeira',
      'Avisos do IPMA e chuva forte prevista',
      'Avisos da Unidade Local de Proteção Civil',
      'O estado dos relatos que enviar',
    ].map((p) => `<li>${icon('check')}<span>${p}</span></li>`).join('')}</ul>
    <button class="btn btn-primary" type="button" data-valor="sim">Ativar os avisos</button>
    <button class="btn btn-sec" type="button" data-valor="nao">Agora não</button>
    <p class="perm-nota">A seguir, o telemóvel pede autorização. Pode mudar quando quiser em Sobre a app → Notificações.</p>`, (v) => {
    if (v !== 'sim') return;
    ativar()
      .then(() => window.dispatchEvent(new CustomEvent('pcc:dados')))
      .catch(() => { /* recusou ou sem rede: fica o ecrã das notificações */ });
  });
}

/* ---------- Ecrã "Notificações" ---------- */

export function corpoNotificacoes() {
  const temas = temasEscolhidos();
  return `
    <div data-push>
      <p class="intro">Receba no telemóvel um aviso quando houver perigo na freguesia, mesmo com a app fechada.</p>
      <div class="push-estado" data-estado aria-live="polite"></div>
      <section class="guia-sec" aria-labelledby="push-temas">
        <h2 class="sh" id="push-temas">O que quer receber</h2>
        <ul class="ops">${TEMAS.map((t) => `
          <li><label class="op">
            <input type="checkbox" value="${t.id}"${temas.includes(t.id) ? ' checked' : ''}>
            <span class="op-txt"><span class="op-t">${esc(t.nome)}</span><span class="op-d">${esc(t.desc)}</span></span>
          </label></li>`).join('')}</ul>
        <p class="mapa-msg" aria-live="polite" data-guardado></p>
      </section>
      <p class="nota">A app verifica de 10 em 10 minutos, por isso um aviso pode chegar com alguns minutos de atraso. As notificações não substituem o 112 nem as indicações das autoridades.</p>
      <p class="nota">Para as enviar, o servidor guarda o endereço que o seu navegador dá para as notificações, os temas escolhidos e os códigos dos relatos que enviou. Nada mais. <a href="#/privacidade">Os seus dados</a>.</p>
    </div>`;
}

const ESTADOS = {
  indisponivel: () => '<p class="push-msg">As notificações ainda não estão disponíveis.</p>',
  'sem-suporte': () => '<p class="push-msg">Este navegador não recebe notificações. No Android, abra a app no Chrome. No iPhone, instale a app no ecrã principal.</p>',
  'ios-instalar': () => `
    <p class="push-msg">No iPhone e no iPad, as notificações só funcionam com a app instalada no ecrã principal (iOS 16.4 ou mais recente). Depois de a instalar, abra-a pelo ícone e volte aqui.</p>
    <button class="btn btn-primary" type="button" data-action="install">Como instalar a app</button>`,
  bloqueadas: () => '<p class="push-msg">As notificações estão bloqueadas para esta app. Para as receber, permita-as nas definições do telemóvel (ou do navegador, no cadeado ao lado do endereço) e volte aqui.</p>',
  ligadas: () => `
    <p class="push-ok">${icon('check')}<span>As notificações estão ligadas neste telemóvel.</span></p>
    <button class="btn btn-sec" type="button" data-desligar>Desligar as notificações</button>`,
  desligadas: () => `
    <button class="btn btn-primary" type="button" data-ativar>Ativar as notificações</button>
    <p class="push-dica">A seguir, o telemóvel pede autorização.</p>`,
};

export function montarNotificacoes(raiz) {
  const zona = raiz.querySelector('[data-push]');
  if (!zona) return;
  const estado = zona.querySelector('[data-estado]');
  const guardado = zona.querySelector('[data-guardado]');

  async function mostrar(msgErro = '') {
    let s = suporte();
    if (s === 'ok') {
      let sub = null;
      try { sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); } catch { /* sem inscrição */ }
      s = sub && Notification.permission === 'granted' && notificacoesLigadas() ? 'ligadas' : 'desligadas';
    }
    estado.innerHTML = ESTADOS[s]() + (msgErro ? `<p class="rel-erro-msg" role="alert">${esc(msgErro)}</p>` : '');
    estado.querySelector('[data-ativar]')?.addEventListener('click', async (ev) => {
      ev.currentTarget.disabled = true;
      try {
        await ativar();
        mostrar();
      } catch (e) {
        let m = 'Não foi possível ativar as notificações. Tente outra vez.';
        if (e.codigo === 'denied') m = '';
        else if (e.codigo === 'default') m = 'Para receber os avisos, toque em "Permitir" quando o telemóvel perguntar.';
        else if (e.codigo === 'sem-sw') m = e.message;
        else if (semRede(e)) m = 'Sem internet. Ligue-se à rede e tente outra vez.';
        else if (e.status === 404) m = 'As notificações ainda não estão disponíveis.';
        mostrar(m);
      }
    });
    estado.querySelector('[data-desligar]')?.addEventListener('click', async () => {
      await desligar();
      mostrar();
    });
  }

  // Ao abrir este ecrã, confirma a inscrição no servidor (e liga-a, se o telemóvel já autorizou).
  sincronizarNotificacoes({ forcar: true }).then(() => { if (zona.isConnected) mostrar(); });

  zona.querySelectorAll('input[type="checkbox"]').forEach((c) => c.addEventListener('change', async () => {
    guardar(CH_TEMAS, [...zona.querySelectorAll('input[type="checkbox"]:checked')].map((x) => x.value));
    if (!notificacoesLigadas()) { guardado.textContent = 'Escolha guardada. Vale quando ativar as notificações.'; return; }
    guardado.textContent = 'A guardar…';
    try {
      await registar(await inscricao(await registo()));
      guardado.textContent = 'Guardado.';
    } catch (e) {
      guardado.textContent = semRede(e) ? 'Sem internet: a escolha segue quando houver rede.' : 'Não foi possível guardar. Tente outra vez.';
    }
  }));

  mostrar();
}

/* ---------- Avisos da Unidade Local, no início da app ---------- */

const RECENTE = 3 * 24 * 3600 * 1000; // no início, só os dos últimos 3 dias
let pedido = null;
let ultimo = 0;

export function blocoAvisosUnidade() {
  const lista = (ler(CH_AVISOS, []) || []).filter((a) => Date.now() - Date.parse(a.criado_em) < RECENTE);
  if (!lista.length) return '';
  return `
    <section class="avu" aria-label="Avisos da Unidade Local">${lista.map((a) => `
      <div class="avu-a">
        ${icon('alert')}
        <div>
          <p class="avu-t">${esc(a.titulo)}</p>
          <p class="avu-d">${esc(a.texto)}</p>
          <p class="avu-m">Unidade Local de Proteção Civil · ${quando(Date.parse(a.criado_em))}</p>
        </div>
      </div>`).join('')}
    </section>`;
}

// Vai buscar os avisos recentes (públicos). Devolve true se mudaram.
export function atualizarAvisosUnidade() {
  if (!servidorConfigurado() || !navigator.onLine) return Promise.resolve(false);
  if (pedido) return pedido;
  if (Date.now() - ultimo < 60 * 1000) return Promise.resolve(false);
  ultimo = Date.now();
  pedido = pedir('/rest/v1/avisos_unidade?select=id,titulo,texto,criado_em&order=criado_em.desc&limit=5')
    .then((lista) => {
      const novo = JSON.stringify(lista || []);
      if (novo === JSON.stringify(ler(CH_AVISOS, []) || [])) return false;
      guardar(CH_AVISOS, lista || []);
      return true;
    })
    .catch(() => false)
    .finally(() => { pedido = null; });
  return pedido;
}
