// Reportar uma situação à Unidade Local de Proteção Civil: o que se passa, uma fotografia
// tirada na app (com a data, a hora e o local escritos por cima, sem precisar de outra app),
// onde é e, se a pessoa quiser, o nome e um contacto. Não é para emergências (112).
//
// Sem rede, o relato fica guardado no telemóvel e segue sozinho quando a rede voltar.
// Cada relato tem um código (gerado aqui) que fica só neste telemóvel: com ele, a pessoa vê
// o estado do seu relato, e mais ninguém o pode ler (ver supabase/schema.sql).

import { conteudo, esc, ligacaoSegura } from './conteudo.js';
import { icon } from './icons.js';
import { ler, guardar } from './store.js';
import { pedir, enviarFoto, servidorConfigurado, semRede } from './servidor.js';
import { criarMapa } from './mapa.js';
import { ondeFica } from './localizacao.js';
import { carregarMapa } from './mapabase.js';
import { quando } from './ipma.js';
import { pedirCamara, camaraAutorizada, pedirLocalizacao, localizacaoAutorizada } from './autorizacoes.js';
import { sincronizarNotificacoes, notificacoesLigadas } from './notificacoes.js';

export const CATEGORIAS = [
  { id: 'arvore', nome: 'Árvore caída ou ramos perigosos', icone: 'wind' },
  { id: 'estrada', nome: 'Estrada cortada ou obstruída', icone: 'alert' },
  { id: 'inundacao', nome: 'Inundação, sarjeta ou valeta entupida', icone: 'flood' },
  { id: 'terreno', nome: 'Terreno por limpar junto a casas', icone: 'fire' },
  { id: 'cabos', nome: 'Cabos elétricos ou postes caídos', icone: 'bolt', dica: 'Não se aproxime nem toque nos cabos. Ligue também para a E-REDES: 800 506 506.' },
  { id: 'muro', nome: 'Muro, encosta ou construção em risco', icone: 'home' },
  { id: 'outro', nome: 'Outra situação', icone: 'mensagem' },
];
export const nomeCategoria = (id) => CATEGORIAS.find((c) => c.id === id)?.nome || 'Outra situação';
export const ESTADOS = { por_tratar: 'Recebido', em_curso: 'Em tratamento', resolvido: 'Resolvido', arquivado: 'Arquivado' };

const FILA = 'relatos-fila';
const MEUS = 'relatos-meus';
const lerFila = () => ler(FILA, []) || [];
const lerMeus = () => ler(MEUS, []) || [];

/* ---------- Envio (e fila sem rede) ---------- */

let aEnviar = null;

async function enviarUm(item) {
  let foto = null;
  if (item.foto) {
    foto = `relatos/${item.id}.jpg`;
    const blob = await (await fetch(item.foto)).blob();
    try {
      await enviarFoto(foto, blob);
    } catch (erro) {
      // Já tinha sido enviada numa tentativa anterior: segue.
      if (!(erro.status === 409 || /exist/i.test(erro.message))) throw erro;
    }
  }
  try {
    await pedir('/rest/v1/relatos', { metodo: 'POST', corpo: { id: item.id, ...item.dados, foto }, cabecalhos: { Prefer: 'return=minimal' } });
  } catch (erro) {
    if (erro.status !== 409) throw erro; // 409: o relato já tinha chegado
  }
}

function marcar(id, mudanca) {
  guardar(MEUS, lerMeus().map((m) => (m.id === id ? { ...m, ...mudanca } : m)));
}

// Envia o que estiver na fila. Para à primeira falha de rede; um erro do servidor tira
// o relato da fila e fica marcado, para a pessoa saber.
export function enviarFila() {
  if (aEnviar || !servidorConfigurado() || !navigator.onLine) return aEnviar || Promise.resolve();
  aEnviar = (async () => {
    for (const item of lerFila()) {
      try {
        await enviarUm(item);
        guardar(FILA, lerFila().filter((x) => x.id !== item.id));
        marcar(item.id, { estado: 'por_tratar', enviado: Date.now() });
      } catch (erro) {
        if (semRede(erro)) break;
        guardar(FILA, lerFila().filter((x) => x.id !== item.id));
        marcar(item.id, { estado: 'erro', erro: erro.message });
      }
    }
    window.dispatchEvent(new CustomEvent('pcc:relatos'));
  })().finally(() => { aEnviar = null; });
  return aEnviar;
}

// Estado dos relatos enviados, pelo código guardado neste telemóvel.
async function atualizarEstados() {
  const meus = lerMeus().filter((m) => !['na_fila', 'erro'].includes(m.estado));
  let mudou = false;
  for (const m of meus.slice(0, 20)) {
    try {
      const [r] = await pedir('/rest/v1/rpc/estado_relato', { metodo: 'POST', corpo: { codigo: m.id } });
      if (r && (r.estado !== m.estado || r.atualizado_em !== m.atualizado)) {
        marcar(m.id, { estado: r.estado, atualizado: r.atualizado_em });
        mudou = true;
      }
    } catch { break; }
  }
  return mudou;
}

/* ---------- Fotografia com a data, a hora e o local ---------- */

async function carregarImagem(ficheiro) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(ficheiro, { imageOrientation: 'from-image' }); } catch { /* segue */ }
  }
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = falha;
    img.src = URL.createObjectURL(ficheiro);
  });
}

const fmtData = new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

// Reduz a fotografia (até 1600 píxeis) e escreve por cima a data, a hora e o local.
function carimbar(imagem, { quandoMs, pos, local }) {
  const k = Math.min(1, 1600 / Math.max(imagem.width, imagem.height));
  const w = Math.round(imagem.width * k);
  const h = Math.round(imagem.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(imagem, 0, 0, w, h);
  const linhas = [
    fmtData.format(quandoMs).replace(',', ''),
    pos ? `${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)}` : '',
    local || '',
  ].filter(Boolean);
  const fs = Math.max(14, Math.round(w / 40));
  const pad = Math.round(fs * 0.6);
  const alt = linhas.length * fs * 1.3 + pad * 2;
  g.fillStyle = 'rgba(0, 0, 0, .55)';
  g.fillRect(0, h - alt, w, alt);
  g.fillStyle = '#fff';
  g.font = `700 ${fs}px "Atkinson", system-ui, sans-serif`;
  g.textBaseline = 'top';
  linhas.forEach((l, i) => g.fillText(l, pad, h - alt + pad + i * fs * 1.3, w - pad * 2));
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
}

const paraDataURL = (blob) => new Promise((ok, falha) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = falha;
  r.readAsDataURL(blob);
});

/* ---------- Ecrã ---------- */

function listaMeus() {
  const meus = lerMeus();
  if (!meus.length) return '';
  const etiqueta = (m) => {
    if (m.estado === 'na_fila') return '<span class="rel-e rel-fila">À espera de rede</span>';
    if (m.estado === 'erro') return '<span class="rel-e rel-erro">Não foi aceite</span>';
    return `<span class="rel-e rel-${esc(m.estado)}">${esc(ESTADOS[m.estado] || 'Enviado')}</span>`;
  };
  return `
    <section class="guia-sec" aria-labelledby="rel-meus-t">
      <h2 class="sh" id="rel-meus-t">Os seus relatos</h2>
      <ul class="rel-lista">${meus.slice(0, 20).map((m) => `
        <li class="rel-l">
          <span class="rel-txt"><b>${esc(nomeCategoria(m.categoria))}</b><span>${m.criado ? `Feito ${quando(m.criado)}` : ''}${m.estado === 'erro' && m.erro ? ` · ${esc(m.erro)}` : ''}</span></span>
          ${etiqueta(m)}
        </li>`).join('')}</ul>
      <p class="nota">Só este telemóvel sabe quais são os seus relatos.</p>
    </section>`;
}

export function corpoReportar() {
  if (!servidorConfigurado()) {
    return '<div class="soon"><h2 class="soon-k">Em preparação</h2><p class="soon-t">Em breve vai poder enviar relatos à Unidade Local de Proteção Civil.</p></div>';
  }
  const vespa = (conteudo.contactos?.ligacoes?.itens || []).find((x) => /vespa/i.test(x.nome));
  return `
    <div data-rel>
      <p class="intro">Viu uma situação de risco na freguesia? Envie-a à Unidade Local de Proteção Civil, com uma fotografia e o sítio.</p>
      <p class="av-112">Não é para emergências. Fogo, fumo ou pessoas em perigo: <a href="tel:112">ligue 112</a>.</p>

      <form class="rel-form" data-rel-form novalidate>
        <section class="guia-sec" aria-labelledby="rel-t1">
          <h2 class="sh" id="rel-t1">O que se passa?</h2>
          <ul class="ops">${CATEGORIAS.map((c) => `
            <li><label class="op">
              <input type="radio" name="categoria" value="${c.id}" required>
              <span class="op-txt"><span class="op-t">${icon(c.icone, 'i rel-ic')}${esc(c.nome)}</span>${c.dica ? `<span class="op-d" data-dica="${c.id}" hidden>${esc(c.dica)}</span>` : ''}</span>
            </label></li>`).join('')}</ul>
        </section>

        <section class="guia-sec" aria-labelledby="rel-t2">
          <h2 class="sh" id="rel-t2">Fotografia</h2>
          <p class="nota">Opcional, mas ajuda muito. A app escreve por cima a data, a hora e o local.</p>
          <label class="av-b av-b2 rel-foto-b">${icon('plus-square')}<span data-foto-txt>Tirar uma fotografia</span>
            <input class="vh" type="file" accept="image/*" capture="environment" data-foto>
          </label>
          <div class="rel-foto" data-foto-ver hidden><img alt="Fotografia escolhida" data-foto-img><button type="button" class="av-repor" data-foto-tirar>Retirar a fotografia</button></div>
        </section>

        <section class="guia-sec" aria-labelledby="rel-t3">
          <h2 class="sh" id="rel-t3">Onde é?</h2>
          <button type="button" class="av-b av-b1" data-gps>${icon('alvo')}<span>Estou no sítio: usar a minha localização<small>A app pergunta antes de usar a localização</small></span></button>
          <p class="nota">Ou toque no mapa, no sítio certo.</p>
          <div class="mapa mapa-rel" data-mapa>
            <div class="mapa-mosaicos" data-mosaicos></div>
            <div class="mapa-marcas" data-marcas></div>
            <div class="mapa-ctl">
              <button type="button" data-zoom="1" aria-label="Aproximar">${icon('mais')}</button>
              <button type="button" data-zoom="-1" aria-label="Afastar">${icon('menos')}</button>
            </div>
            <a class="mapa-atr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
          </div>
          <p class="mapa-msg" aria-live="polite" data-onde></p>
        </section>

        <section class="guia-sec" aria-labelledby="rel-t4">
          <h2 class="sh" id="rel-t4">Descreva</h2>
          <label class="fld">
            <span class="fld-a" id="rel-desc-a">O que viu e desde quando, em poucas palavras.</span>
            <textarea rows="4" maxlength="2000" data-desc aria-labelledby="rel-t4" aria-describedby="rel-desc-a" placeholder="Por exemplo: um pinheiro caiu sobre a estrada e não deixa passar carros."></textarea>
          </label>
        </section>

        <section class="guia-sec" aria-labelledby="rel-t5">
          <h2 class="sh" id="rel-t5">Os seus dados (opcional)</h2>
          <p class="nota">Só se quiser que a Unidade Local o possa contactar sobre este relato.</p>
          <label class="fld"><span class="fld-r">Nome</span><input type="text" maxlength="120" autocomplete="name" data-nome></label>
          <label class="fld"><span class="fld-r">Telefone ou email</span><input type="text" maxlength="120" autocomplete="tel" data-contacto></label>
          <label class="vh" aria-hidden="true">Não preencher<input type="text" name="website" tabindex="-1" autocomplete="off" data-mel></label>
        </section>

        <p class="rel-erro-msg" role="alert" data-erro></p>
        <button type="submit" class="av-b av-b1 rel-enviar" data-enviar>${icon('mensagem')}<span>Enviar à Unidade Local</span></button>
        <p class="fld-a av-dica">A fotografia, o sítio e os seus dados só são vistos pela Unidade Local de Proteção Civil. <a href="#/privacidade">Como são usados</a>.</p>
      </form>

      <p class="rel-ok" role="status" data-ok hidden></p>
      <div data-meus>${listaMeus()}</div>

      <section class="guia-sec" aria-labelledby="rel-canais">
        <h2 class="sh" id="rel-canais">Para isto há um canal próprio</h2>
        <ul class="ligs">
          <li><a class="lig" href="tel:112"><span class="lig-txt"><span class="lig-t">Fogo, fumo ou pessoas em perigo</span><span class="lig-d">Ligue 112.</span></span>${icon('phone', 'i lig-ic')}</a></li>
          <li><a class="lig" href="tel:800202252"><span class="lig-txt"><span class="lig-t">Fuga de água ou rotura</span><span class="lig-d">SMAS de Leiria, 800 202 252, 24 horas.</span></span>${icon('phone', 'i lig-ic')}</a></li>
          ${vespa && ligacaoSegura(vespa.url) ? `<li><a class="lig" href="${esc(vespa.url)}" target="_blank" rel="noopener"><span class="lig-txt"><span class="lig-t">Ninho de vespa asiática</span><span class="lig-d">Formulário próprio para ninhos.</span></span>${icon('external', 'i lig-ic')}</a></li>` : ''}
          <li><a class="lig" href="#/sepna"><span class="lig-txt"><span class="lig-t">Lixo, descargas ou queimadas ilegais</span><span class="lig-d">SOS Ambiente e Território (GNR).</span></span>${icon('chev', 'i lig-ic')}</a></li>
        </ul>
      </section>
    </div>`;
}

export function montarReportar(raiz) {
  const zona = raiz.querySelector('[data-rel]');
  if (!zona) return;
  carregarMapa();
  const form = zona.querySelector('[data-rel-form]');
  const erroEl = zona.querySelector('[data-erro]');
  const ondeEl = zona.querySelector('[data-onde]');
  const fotoInput = zona.querySelector('[data-foto]');
  const fotoVer = zona.querySelector('[data-foto-ver]');
  const fotoImg = zona.querySelector('[data-foto-img]');
  const fotoTxt = zona.querySelector('[data-foto-txt]');
  const meusEl = zona.querySelector('[data-meus]');
  let imagem = null;
  let fotoQuando = null;
  let pos = null;
  let urlPrevia = null;

  const mapa = criarMapa(zona.querySelector('[data-mapa]'), {
    aoTocar: (p) => definirPos({ ...p, precisao: null }, 'mapa'),
  });
  const desenharPino = () => mapa.pinos(pos ? [{ lat: pos.lat, lon: pos.lon, classe: 'pino-pessoa ajuda', html: `<span>${icon('alert')}</span>` }] : []);

  function definirPos(p, origem) {
    pos = p;
    desenharPino();
    ondeEl.textContent = `${ondeFica(p)}${origem === 'gps' && p.precisao ? ` · margem de ${Math.round(p.precisao)} m` : ''}. Pode tocar no mapa para corrigir.`;
  }

  function pedirGps(centrar = true) {
    if (!('geolocation' in navigator)) { ondeEl.textContent = 'Este telemóvel não consegue dar a posição. Toque no mapa.'; return; }
    ondeEl.textContent = 'A procurar a sua posição…';
    navigator.geolocation.getCurrentPosition((p) => {
      definirPos({ lat: p.coords.latitude, lon: p.coords.longitude, precisao: p.coords.accuracy }, 'gps');
      if (centrar) mapa.centrar(p.coords.latitude, p.coords.longitude, 17);
    }, (e) => {
      ondeEl.textContent = e.code === 1
        ? 'A localização está desligada para esta app. Toque no mapa, no sítio certo.'
        : 'Não foi possível saber a posição. Toque no mapa, no sítio certo.';
    }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 30000 });
  }

  zona.querySelector('[data-gps]').addEventListener('click', () => pedirLocalizacao('relato', {
    sim: () => pedirGps(),
    nao: () => { ondeEl.textContent = 'Toque no mapa, no sítio certo.'; },
  }));
  zona.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => mapa.zoom(Number(b.dataset.zoom))));

  zona.querySelectorAll('input[name="categoria"]').forEach((r) => r.addEventListener('change', () => {
    zona.querySelectorAll('[data-dica]').forEach((d) => { d.hidden = d.dataset.dica !== r.value; });
  }));

  // Da primeira vez, a app explica para que é a câmara antes de a abrir.
  fotoInput.addEventListener('click', (ev) => {
    if (camaraAutorizada()) return;
    ev.preventDefault();
    pedirCamara(() => fotoInput.click());
  });

  fotoInput.addEventListener('change', async () => {
    const f = fotoInput.files?.[0];
    if (!f) return;
    try {
      imagem = await carregarImagem(f);
      fotoQuando = Date.now();
      if (urlPrevia) URL.revokeObjectURL(urlPrevia);
      urlPrevia = URL.createObjectURL(f);
      fotoImg.src = urlPrevia;
      fotoVer.hidden = false;
      fotoTxt.textContent = 'Tirar outra fotografia';
      // Procura logo o sítio, se a pessoa já autorizou a localização.
      if (!pos && localizacaoAutorizada()) pedirGps(true);
    } catch {
      erroEl.textContent = 'Não foi possível abrir a fotografia. Tente outra vez.';
    }
  });
  zona.querySelector('[data-foto-tirar]').addEventListener('click', () => {
    imagem = null;
    fotoInput.value = '';
    fotoVer.hidden = true;
    fotoTxt.textContent = 'Tirar uma fotografia';
  });

  const mostrarMeus = () => { meusEl.innerHTML = listaMeus(); };
  window.addEventListener('pcc:relatos', mostrarMeus);
  window.addEventListener('hashchange', () => window.removeEventListener('pcc:relatos', mostrarMeus), { once: true });
  atualizarEstados().then((mudou) => { if (mudou) mostrarMeus(); });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erroEl.textContent = '';
    const categoria = form.querySelector('input[name="categoria"]:checked')?.value;
    const descricao = zona.querySelector('[data-desc]').value.trim();
    if (!categoria) { erroEl.textContent = 'Escolha o que se passa.'; zona.querySelector('#rel-t1').scrollIntoView({ block: 'start' }); return; }
    if (!pos) { erroEl.textContent = 'Indique onde é: use a sua localização ou toque no mapa.'; zona.querySelector('#rel-t3').scrollIntoView({ block: 'start' }); return; }
    if (descricao.length < 3) { erroEl.textContent = 'Escreva o que viu, em poucas palavras.'; zona.querySelector('[data-desc]').focus(); return; }
    if (zona.querySelector('[data-mel]').value) return; // um robô preencheu o campo escondido

    const botao = zona.querySelector('[data-enviar]');
    botao.disabled = true;
    const local = ondeFica(pos);
    const id = crypto.randomUUID();
    const item = {
      id,
      dados: {
        categoria, descricao, lat: pos.lat, lon: pos.lon, precisao: pos.precisao ?? null, local_texto: local,
        nome: zona.querySelector('[data-nome]').value.trim() || null,
        contacto: zona.querySelector('[data-contacto]').value.trim() || null,
      },
      foto: null,
    };
    try {
      if (imagem) item.foto = await paraDataURL(await carimbar(imagem, { quandoMs: fotoQuando, pos, local }));
      guardar(FILA, [...lerFila(), item]);
      guardar(MEUS, [{ id, categoria, criado: Date.now(), estado: 'na_fila' }, ...lerMeus()]);
    } catch {
      botao.disabled = false;
      erroEl.textContent = 'Não há espaço no telemóvel para guardar o relato. Tente sem fotografia.';
      return;
    }
    await enviarFila();
    const enviado = !lerFila().some((x) => x.id === id);
    const ok = zona.querySelector('[data-ok]');
    ok.hidden = false;
    ok.innerHTML = enviado
      ? `${icon('check')}<span><b>Relato enviado.</b> A Unidade Local vai vê-lo. Pode acompanhar o estado em baixo, em "Os seus relatos".</span>`
      : `${icon('info')}<span><b>Relato guardado no telemóvel.</b> Segue sozinho quando houver rede.</span>`;
    // Com as notificações ligadas, o código deste relato segue para o servidor, para avisar
    // quando o estado mudar. Senão, sugere ligá-las.
    if (notificacoesLigadas()) sincronizarNotificacoes();
    else ok.querySelector('span').insertAdjacentHTML('beforeend', ' <a href="#/notificacoes">Receber uma notificação quando o estado mudar</a>.');
    form.hidden = true;
    mostrarMeus();
    ok.scrollIntoView({ block: 'center' });
  });
}
