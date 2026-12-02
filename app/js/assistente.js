// Assistente (fase 5): perguntas por escrito ou por voz, respondidas pela função do Supabase
// (supabase/functions/assistente) só com o conteúdo da app e a situação de agora.
// A voz usa o que o telemóvel já tem: o reconhecimento de voz para ditar e a voz do sistema
// para ler a resposta. As perguntas e as respostas ficam só neste ecrã (não são guardadas).
// Os administradores ligam e desligam o assistente, e a voz, na administração.

import { esc } from './conteudo.js';
import { icon } from './icons.js';
import { ler, guardar } from './store.js';
import { pedir, servidorConfigurado } from './servidor.js';
import { SUPABASE_URL, SUPABASE_CHAVE } from './config.js';
import { pedirMicrofone, perguntar } from './autorizacoes.js';
import { ehIOS } from './install.js';

const CH_ESTADO = 'assistente-estado';
const SUGESTOES = [
  'O que devo pôr na mochila de emergência?',
  'O que fazer num sismo?',
  'Há incêndios perto de Caranguejeira?',
  'Qual é o número da Junta de Freguesia?',
];
const ERROS = {
  desligado: 'O assistente está desligado de momento. Veja os guias em "O que fazer se…".',
  configuracao: 'O assistente ainda não está pronto. Veja os guias em "O que fazer se…".',
  limite_pessoa: 'Fez muitas perguntas na última hora. Tente outra vez daqui a pouco.',
  limite_global: 'O assistente está com muitas perguntas. Tente outra vez daqui a pouco.',
  limite_mensal: 'O assistente chegou ao limite deste mês. Volta no início do próximo. Até lá, veja os guias em "O que fazer se…".',
  rede: 'Sem internet, o assistente não responde. Os guias em "O que fazer se…" funcionam sem rede.',
  falhou: 'Não foi possível responder agora. Tente outra vez.',
};

/* ---------- Ligado ou desligado (definido na administração) ---------- */

export const estadoAssistente = () => ler(CH_ESTADO, null) || { ativo: false, voz: false };
export const assistenteAtivo = () => estadoAssistente().ativo === true;

let pedidoEstado = null;
// Ao abrir a app: pergunta ao servidor se o assistente está ligado. Devolve true se mudou.
export function atualizarEstadoAssistente() {
  if (!servidorConfigurado() || !navigator.onLine) return Promise.resolve(false);
  if (pedidoEstado) return pedidoEstado;
  pedidoEstado = pedir('/rest/v1/rpc/assistente_estado', { metodo: 'POST', corpo: {} })
    .then((e) => {
      const novo = { ativo: e?.ativo === true, voz: e?.voz !== false };
      const antes = estadoAssistente();
      guardar(CH_ESTADO, novo);
      return antes.ativo !== novo.ativo || antes.voz !== novo.voz;
    })
    .catch(() => false)
    .finally(() => { pedidoEstado = null; });
  return pedidoEstado;
}

const contar = (evento) => pedir('/rest/v1/rpc/assistente_contar', { metodo: 'POST', corpo: { p_evento: evento } }).catch(() => {});

/* ---------- Voz ---------- */

const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
const podeDitar = () => Boolean(Reconhecimento) && estadoAssistente().voz;
const podeOuvir = () => 'speechSynthesis' in window && estadoAssistente().voz;

// As vozes do telemóvel carregam-se aos poucos (no Android chegam depois): guardam-se aqui,
// para no toque em "Ouvir" a escolha ser imediata (o iPhone só fala dentro do toque).
let vozes = [];
function carregarVozes() {
  if (!('speechSynthesis' in window)) return;
  const ler = () => { vozes = window.speechSynthesis.getVoices(); };
  ler();
  window.speechSynthesis.addEventListener?.('voiceschanged', ler);
}

// Português de Portugal primeiro; se o telemóvel só tiver a do Brasil, essa; nunca uma inglesa.
const dePortugal = (v) => /^pt[-_]PT$/i.test(v.lang) || /portugal/i.test(v.name);
function vozPortuguesa() {
  const pt = vozes.filter((v) => /^pt([-_]|$)/i.test(v.lang));
  return pt.find((v) => dePortugal(v) && v.localService) || pt.find(dePortugal) || pt[0] || null;
}
export const temVozPortuguesa = () => Boolean(vozPortuguesa());
export const temVozDePortugal = () => vozes.some((v) => /^pt/i.test(v.lang) && dePortugal(v));

/* ---------- Pedir para instalar a voz de Portugal ---------- */

const CH_VOZ_PERGUNTADA = 'voz-pt-perguntada';

// Um site não consegue instalar vozes nem abrir as definições do telemóvel: explica-se como.
function passosInstalarVoz() {
  if (ehIOS()) {
    return [
      'Abra as <b>Definições</b> do iPhone ou iPad.',
      'Vá a <b>Acessibilidade</b> → <b>Conteúdo falado</b> → <b>Vozes</b>.',
      'Escolha <b>Português (Portugal)</b> e descarregue uma voz, por exemplo a <b>Joana</b>.',
      'Volte à app e toque outra vez em <b>Ouvir a resposta</b>.',
    ];
  }
  if (/Android/i.test(navigator.userAgent)) {
    return [
      'Abra as <b>Definições</b> do telemóvel e procure <b>Texto para voz</b> (está em Idioma e introdução, Gestão geral ou Acessibilidade, conforme a marca).',
      'Toque na roda dentada ao lado do motor de voz (por exemplo <b>Google</b>) e depois em <b>Instalar dados de voz</b>.',
      'Escolha <b>Português (Portugal)</b> e descarregue a voz.',
      'Volte à app e toque outra vez em <b>Ouvir a resposta</b>.',
    ];
  }
  return [
    'Nas definições do computador, procure <b>Voz</b> ou <b>Texto para voz</b>.',
    'Acrescente a voz de <b>Português (Portugal)</b>.',
    'Volte à app e toque outra vez em <b>Ouvir a resposta</b>.',
  ];
}

// `ouvir` corre dentro do toque em "Ouvir mesmo assim", para o telemóvel deixar falar.
export function pedirVozPortuguesa(ouvir) {
  guardar(CH_VOZ_PERGUNTADA, true);
  const brasil = temVozPortuguesa();
  perguntar(`
    <h2 class="sheet-t" id="perm-t">Instalar a voz em português</h2>
    <p class="sheet-d">${brasil
      ? 'Este telemóvel só tem a voz em português do Brasil. Para ouvir as respostas com a pronúncia de cá, instale a voz de Portugal:'
      : 'Este telemóvel não tem uma voz em português, por isso as respostas seriam lidas com sotaque estrangeiro. Para as ouvir bem, instale a voz de Portugal:'}</p>
    <ol class="steps">${passosInstalarVoz().map((p) => `<li><span>${p}</span></li>`).join('')}</ol>
    <button class="btn btn-primary" type="button" data-valor="nao">Percebi</button>
    <button class="btn btn-sec" type="button" data-valor="sim">${brasil ? 'Ouvir com a voz do Brasil' : 'Ouvir mesmo assim'}</button>`, (v) => {
    if (v === 'sim') ouvir();
  });
}

const DIGITOS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const algarismos = (grupo) => [...grupo].map((d) => DIGITOS[Number(d)]).join(' ');

// O texto como se diz em voz alta, em português: os números de telefone algarismo a algarismo
// (em grupos, como se dizem cá), o 112 como "cento e doze" e as unidades por extenso. Assim a voz
// nunca os lê "à inglesa" nem como um número enorme.
export function textoParaFala(texto) {
  return String(texto)
    .replace(/^\s*(\d+)\.\s*/gm, '$1: ')
    .replace(/\b\d{9}\b/g, (n) => `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`)
    .replace(/\b\d{2,3}(?:[ .]\d{2,3}){2,3}\b/g, (n) => n.split(/[ .]/).map(algarismos).join(', '))
    .replace(/(^|[^\d])112(?!\d)/g, '$1cento e doze')
    .replace(/(\d)\s*km\/h/gi, '$1 quilómetros por hora')
    .replace(/(\d)\s*km\b/gi, '$1 quilómetros')
    .replace(/(\d)\s*mm\b/gi, '$1 milímetros')
    .replace(/(\d)\s*°\s*C\b/g, '$1 graus')
    .replace(/(\d)\s*%/g, '$1 por cento');
}

function ler_em_voz_alta(texto, aoAcabar) {
  const s = window.speechSynthesis;
  s.cancel();
  const fala = new SpeechSynthesisUtterance(textoParaFala(texto));
  const v = vozPortuguesa();
  fala.lang = v?.lang?.replace('_', '-') || 'pt-PT';
  if (v) fala.voice = v;
  fala.rate = 0.95;
  fala.onend = aoAcabar;
  fala.onerror = aoAcabar;
  s.speak(fala);
}

/* ---------- Ecrã ---------- */

export function corpoAssistente() {
  if (!assistenteAtivo()) {
    return `
      <div class="soon">
        <h2 class="soon-k">O assistente não está disponível</h2>
        <p class="soon-t">Para saber o que fazer, veja os guias em <a href="#/agir">O que fazer se…</a>. Numa emergência, ligue <a href="tel:112">112</a>.</p>
      </div>`;
  }
  return `
    <div data-ass>
      <div class="ass-linha ass-ola">
        <img class="ass-av ass-av-grande" src="img/mascote.svg" alt="" width="56" height="56">
        <div class="ass-resp"><p class="ass-texto"><b>Olá! Sou o assistente da Proteção Civil de Caranguejeira.</b> Pergunte-me o que fazer numa emergência, o que pôr nos kits ou que contactos usar.</p></div>
      </div>
      <p class="ass-112-linha">Emergência? Não espere pela resposta: <a href="tel:112">ligue 112</a>.</p>
      <div class="ass-conversa" data-conversa aria-live="polite">
        <ul class="ass-sug" data-sugestoes>${SUGESTOES.map((s) => `<li><button type="button" class="ass-sug-b">${esc(s)}</button></li>`).join('')}</ul>
      </div>
      <form class="ass-form" data-ass-form novalidate>
        <label class="vh" for="ass-pergunta">A sua pergunta</label>
        <textarea id="ass-pergunta" rows="4" maxlength="600" placeholder="Escreva aqui a sua pergunta" data-pergunta></textarea>
        <div class="ass-botoes">
          ${podeDitar() ? `<button type="button" class="av-b av-b2 ass-voz" data-voz aria-pressed="false">${icon('micro')}<span data-voz-txt>Falar</span></button>` : ''}
          <button type="submit" class="av-b av-b1 ass-enviar" data-enviar>${icon('arrow')}<span>Perguntar</span></button>
        </div>
      </form>
      <p class="ass-nota">Respostas geradas por IA (Claude) a partir da app; podem ter erros. Não escreva dados pessoais. <a href="#/privacidade">Saber mais</a></p>
    </div>`;
}

export function montarAssistente(raiz) {
  const zona = raiz.querySelector('[data-ass]');
  if (!zona) return;
  contar('abrir');
  carregarVozes();
  const conversa = zona.querySelector('[data-conversa]');
  const form = zona.querySelector('[data-ass-form]');
  const caixa = zona.querySelector('[data-pergunta]');
  const enviar = zona.querySelector('[data-enviar]');
  const botaoVoz = zona.querySelector('[data-voz]');
  const historico = []; // { papel: 'eu' | 'assistente', texto }
  let ocupado = false;

  const rolar = (el) => el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });

  function bolhaPergunta(texto, porVoz) {
    zona.querySelector('[data-sugestoes]')?.remove();
    const el = document.createElement('div');
    el.className = 'ass-eu';
    el.innerHTML = `<p>${esc(texto)}</p>${porVoz ? `<span class="ass-meta">${icon('micro')}Ditada</span>` : ''}`;
    conversa.append(el);
    rolar(el);
  }

  // A resposta vem ao lado da cara do assistente.
  function bolhaResposta() {
    const linha = document.createElement('div');
    linha.className = 'ass-linha';
    linha.innerHTML = '<img class="ass-av" src="img/mascote.svg" alt="" width="36" height="36"><div class="ass-resp"><p class="ass-a-pensar"><span></span><span></span><span></span><span class="vh">A pensar…</span></p></div>';
    conversa.append(linha);
    rolar(linha);
    return linha.querySelector('.ass-resp');
  }

  function mostrarResposta(el, d, lerLogo) {
    // Numa emergência, o 112 já está no botão vermelho do topo: não se repete na lista.
    const tels = (d.telefones || []).filter((t) => !(d.emergencia && t.numero === '112'));
    el.innerHTML = `
      ${d.emergencia ? `<a class="ass-112" href="tel:112">${icon('phone')}Ligar 112</a>` : ''}
      <p class="ass-texto">${esc(d.resposta)}</p>
      ${tels.length ? `<div class="ass-acoes">${tels.map((t) => `<a class="ass-tel" href="tel:${esc(t.numero.replace(/\s+/g, ''))}" data-conta="telefone">${icon('phone')}<span><b>${esc(t.numero)}</b>${esc(t.nome)}</span></a>`).join('')}</div>` : ''}
      ${d.ligacoes?.length ? `<div class="ass-acoes">${d.ligacoes.map((l) => `<a class="ass-lig" href="${esc(l.rota)}" data-conta="ligacao">${esc(l.titulo)}${icon('chev')}</a>`).join('')}</div>` : ''}
      ${podeOuvir() ? `<button type="button" class="ass-ouvir" data-ouvir aria-pressed="false">${icon('som')}<span>Ouvir a resposta</span></button>` : ''}`;
    el.querySelectorAll('[data-conta]').forEach((a) => a.addEventListener('click', () => contar(a.dataset.conta)));
    const ouvir = el.querySelector('[data-ouvir]');
    if (ouvir) {
      const parar = () => { ouvir.setAttribute('aria-pressed', 'false'); ouvir.querySelector('span').textContent = 'Ouvir a resposta'; };
      const falar = () => {
        contar('ouvir');
        ouvir.setAttribute('aria-pressed', 'true');
        ouvir.querySelector('span').textContent = 'Parar';
        // Em voz alta também vão os números sugeridos (por baixo da resposta só se veem).
        const inicio = d.emergencia && !/^\s*ligue já 112/i.test(d.resposta) ? 'Ligue já 112. ' : '';
        const numeros = tels.length ? ` Números: ${tels.map((t) => `${t.nome}, ${t.numero}`).join('. ')}.` : '';
        ler_em_voz_alta(`${inicio}${d.resposta}${numeros}`, parar);
        // Sem a voz de Portugal: uma linha discreta com a ajuda, para quando quiser instalá-la.
        if (vozes.length && !temVozDePortugal() && !el.querySelector('.ass-sem-voz')) {
          ouvir.insertAdjacentHTML('afterend', '<p class="ass-sem-voz">Sem a voz em português de Portugal neste telemóvel. <button type="button" class="ass-como" data-como-voz>Como instalar</button></p>');
          el.querySelector('[data-como-voz]').addEventListener('click', () => pedirVozPortuguesa(() => {}));
        }
      };
      ouvir.addEventListener('click', () => {
        if (ouvir.getAttribute('aria-pressed') === 'true') { window.speechSynthesis.cancel(); parar(); return; }
        if (!vozes.length) vozes = window.speechSynthesis.getVoices();
        // Da primeira vez, se faltar a voz de Portugal, explica como a instalar (só se se souber
        // que falta: sem a lista de vozes, lê na mesma).
        if (vozes.length && !temVozDePortugal() && !ler(CH_VOZ_PERGUNTADA, false)) {
          pedirVozPortuguesa(falar);
          return;
        }
        falar();
      });
      // Pergunta feita por voz: a resposta é lida logo em voz alta.
      if (lerLogo) ouvir.click();
    }
    rolar(el);
  }

  function mostrarErro(el, codigo) {
    el.innerHTML = `<p class="ass-erro">${esc(ERROS[codigo] || ERROS.falhou)}</p>${['desligado', 'limite_mensal', 'rede', 'configuracao'].includes(codigo) ? '<a class="ass-lig" href="#/agir">O que fazer se…</a>' : ''}`;
    rolar(el);
  }

  async function perguntar(texto, porVoz = false) {
    const pergunta = texto.replace(/\s+/g, ' ').trim();
    if (pergunta.length < 2 || ocupado) return;
    ocupado = true;
    enviar.disabled = true;
    caixa.value = '';
    bolhaPergunta(pergunta, porVoz);
    const el = bolhaResposta();
    if (!navigator.onLine) { mostrarErro(el, 'rede'); ocupado = false; enviar.disabled = false; return; }
    try {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/assistente`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_CHAVE },
        body: JSON.stringify({ pergunta, voz: porVoz, historico: historico.slice(-6) }),
      });
      const d = await r.json().catch(() => ({}));
      if (d.resposta) {
        historico.push({ papel: 'eu', texto: pergunta }, { papel: 'assistente', texto: d.resposta });
        mostrarResposta(el, d, porVoz);
      } else {
        if (d.erro === 'desligado') { guardar(CH_ESTADO, { ...estadoAssistente(), ativo: false }); }
        mostrarErro(el, d.erro || 'falhou');
      }
    } catch {
      mostrarErro(el, navigator.onLine ? 'falhou' : 'rede');
    } finally {
      ocupado = false;
      enviar.disabled = false;
    }
  }

  form.addEventListener('submit', (ev) => { ev.preventDefault(); perguntar(caixa.value); });
  caixa.addEventListener('keydown', (ev) => {
    // Enter envia; Shift+Enter muda de linha (no computador).
    if (ev.key === 'Enter' && !ev.shiftKey && !matchMedia('(pointer: coarse)').matches) { ev.preventDefault(); perguntar(caixa.value); }
  });
  zona.querySelectorAll('.ass-sug-b').forEach((b) => b.addEventListener('click', () => perguntar(b.textContent)));

  // Ditar: o reconhecimento de voz do telemóvel passa a fala a texto e a pergunta segue sozinha.
  if (botaoVoz) {
    const txt = botaoVoz.querySelector('[data-voz-txt]');
    let rec = null;
    const parar = () => { botaoVoz.setAttribute('aria-pressed', 'false'); txt.textContent = 'Falar'; rec = null; };
    const comecar = () => {
      window.speechSynthesis?.cancel();
      rec = new Reconhecimento();
      rec.lang = 'pt-PT';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let final = '';
      rec.onresult = (e) => {
        let provisorio = '';
        for (let i = e.resultIndex; i < e.results.length; i += 1) {
          if (e.results[i].isFinal) final += e.results[i][0].transcript;
          else provisorio += e.results[i][0].transcript;
        }
        caixa.value = `${final}${provisorio}`.trim();
      };
      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') caixa.placeholder = 'O microfone está bloqueado para esta app. Escreva a pergunta.';
        else if (e.error === 'no-speech') caixa.placeholder = 'Não ouvi nada. Toque em "Falar" e diga a pergunta.';
      };
      rec.onend = () => {
        parar();
        if (final.trim()) perguntar(final, true);
      };
      botaoVoz.setAttribute('aria-pressed', 'true');
      txt.textContent = 'A ouvir… toque para parar';
      try { rec.start(); } catch { parar(); }
    };
    botaoVoz.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      pedirMicrofone(comecar);
    });
  }

  window.addEventListener('hashchange', () => window.speechSynthesis?.cancel(), { once: true });
}
