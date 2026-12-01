// Mapa da freguesia: Caranguejeira num mapa só, com os incêndios ativos (Fogos.pt), os pontos
// de encontro da família, os locais de referência e os lugares, e a chuva prevista.
// Com internet, o fundo são os mosaicos do OpenStreetMap; sem internet, o mapa guardado na
// app (mapabase.js). Mais tarde: estradas cortadas indicadas pela Unidade Local.

import { conteudo, esc } from './conteudo.js';
import { ler, guardar } from './store.js';
import { icon } from './icons.js';
import { criarMapa } from './mapa.js';
import { lerEncontro } from './plano.js';
import { fogosGuardados, atualizarFogos, tituloFogo, fogoAtivo, kmFogo, porqueAntigo, SITE_FOGOS } from './fogos.js';
import { meteoValido, meteoGuardado } from './meteo.js';
import { horaPortugal, hora, dia, quando } from './ipma.js';
import { nivel } from './tabelas.js';
import { pedir, servidorConfigurado } from './servidor.js';

// Estradas cortadas indicadas pela Unidade Local (área de administração). A última lista
// fica guardada para se ver sem rede.
const cortesGuardados = () => (ler('cortes', null)?.lista || [])
  .filter((c) => Array.isArray(c.pontos) && c.pontos.length && (!c.fim || Date.parse(c.fim) > Date.now()));
function atualizarCortes() {
  if (!servidorConfigurado()) return Promise.resolve(false);
  return pedir('/rest/v1/cortes?select=id,titulo,descricao,pontos,inicio,fim&order=inicio.desc&limit=100')
    .then((lista) => {
      const antes = JSON.stringify(ler('cortes', null)?.lista || []);
      guardar('cortes', { obtido: Date.now(), lista });
      return antes !== JSON.stringify(lista);
    })
    .catch(() => false);
}

const CAMADAS = [
  { id: 'fogos', nome: 'Incêndios', icone: 'fire' },
  { id: 'encontro', nome: 'Pontos de encontro', icone: 'pin' },
  { id: 'refs', nome: 'Locais de referência', icone: 'home' },
  { id: 'cortes', nome: 'Estradas cortadas', icone: 'alert' },
];
// As camadas escolhidas ficam lembradas neste telemóvel.
const lerCamadas = () => ({ fogos: true, encontro: true, refs: true, cortes: true, ...(ler('mapa-camadas', null) || {}) });
const guardarCamadas = (v) => guardar('mapa-camadas', v);

const comoChegar = (x) => `https://www.google.com/maps/dir/?api=1&destination=${x.lat.toFixed(6)},${x.lon.toFixed(6)}`;
const TIPOS = { encontro: 'Ponto de encontro oficial', abrigo: 'Abrigo', junta: 'Junta de Freguesia', saude: 'Saúde', escola: 'Escola', bombeiros: 'Bombeiros', gnr: 'GNR', outro: 'Referência' };

// Chuva nas próximas 12 horas em Caranguejeira (Open-Meteo): quando começa e quanto.
function chuvaPrevista(agora = Date.now()) {
  if (!meteoValido(agora)) return '';
  const horas = (meteoGuardado().horas || [])
    .map((h) => ({ ...h, ms: horaPortugal(h.quando) }))
    .filter((h) => h.ms > agora - 30 * 60e3 && h.ms <= agora + 12 * 3600e3);
  const com = horas.filter((h) => h.mm >= 0.2);
  if (!com.length) return `<p class="mf-chuva">${icon('sol')}<span>Sem chuva prevista nas próximas 12 horas.</span></p>`;
  const max = Math.max(...com.map((h) => h.mm));
  const n = nivel('chuva', max);
  const quando = com[0].ms <= agora ? 'agora' : `${dia(com[0].ms, agora)} a partir das ${hora(com[0].ms)}`;
  const mm = String(Math.round(max * 10) / 10).replace('.', ',');
  return `<p class="mf-chuva${n && n.i >= 2 ? ' forte' : ''}">${icon('chuva')}<span><b>Chuva prevista ${quando}</b>${n ? `${n.nome}, até ${mm} mm numa hora.` : ''}</span></p>`;
}

export function corpoMapaFreguesia() {
  const camadas = lerCamadas();
  const d = fogosGuardados();
  const obtido = d?.obtido ? Date.parse(d.obtido) : null;
  const antigo = obtido && Date.now() - obtido > 3600e3;
  return `
    <div data-mf>
      <p class="intro">Incêndios, pontos de encontro e locais de referência na freguesia. O mapa fica guardado no telemóvel e funciona sem internet.</p>
      ${chuvaPrevista()}
      <div class="mf-camadas" role="group" aria-label="O que mostrar no mapa">
        ${CAMADAS.map((c) => `<button type="button" class="mf-cam" data-camada="${c.id}" aria-pressed="${camadas[c.id] !== false}">${icon(c.icone)}${c.nome}</button>`).join('')}
      </div>
      <div class="mapa mapa-freguesia" data-mapa>
        <div class="mapa-mosaicos" data-mosaicos></div>
        <div class="mapa-marcas" data-marcas></div>
        <div class="mapa-ctl">
          <button type="button" data-zoom="1" aria-label="Aproximar">${icon('mais')}</button>
          <button type="button" data-zoom="-1" aria-label="Afastar">${icon('menos')}</button>
          <button type="button" data-aqui aria-label="Mostrar onde estou">${icon('alvo')}</button>
          <button type="button" data-tudo aria-label="Ver a freguesia toda">${icon('home')}</button>
        </div>
        <a class="mapa-atr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
      </div>
      <p class="mapa-msg" aria-live="polite" data-mf-msg></p>
      <div class="mf-info" data-mf-info hidden></div>
      ${antigo ? `<p class="nota">Incêndios: ${esc(porqueAntigo(obtido))}. Podem já não estar certos.</p>` : ''}
      <ul class="mf-legenda" aria-label="Legenda">
        <li><span class="mf-s mf-s-fogo">${icon('fire')}</span>Incêndio ou outra ocorrência (com a cor do estado no Fogos.pt)</li>
        <li><span class="mf-s mf-s-enc">1</span>O seu ponto de encontro</li>
        <li><span class="mf-s mf-s-ref">${icon('pin')}</span>Local de referência</li>
        <li><span class="mf-s mf-s-corte">${icon('alert')}</span>Estrada cortada (indicada pela Unidade Local)</li>
        <li><span class="mf-s mf-s-aqui"></span>Onde está agora</li>
        <li><span class="mf-s mf-s-limite"></span>Limite da freguesia (mapa sem internet)</li>
      </ul>
      <p class="meta">Mapa: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>. Incêndios: <a href="${SITE_FOGOS}" target="_blank" rel="noopener">Fogos.pt</a>. Chuva: Open-Meteo.com.</p>
    </div>`;
}

export function montarMapaFreguesia(raiz) {
  const zona = raiz.querySelector('[data-mf]');
  if (!zona) return;
  atualizarFogos().then((mudou) => { if (mudou) window.dispatchEvent(new CustomEvent('pcc:dados')); });
  const mapaEl = zona.querySelector('[data-mapa]');
  const info = zona.querySelector('[data-mf-info]');
  const msg = zona.querySelector('[data-mf-msg]');
  const mapa = criarMapa(mapaEl, { limitar: true });
  let camadas = lerCamadas();
  let aqui = null;

  const mostrarInfo = (html) => { info.innerHTML = html; info.hidden = false; };

  const desenhar = () => {
    const lista = [];
    if (camadas.refs !== false) {
      (conteudo.pontos?.pontos || []).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon)).forEach((x) => lista.push({
        lat: x.lat, lon: x.lon, classe: 'pino-ref', html: icon('pin'), rotulo: x.nome,
        acao: () => mostrarInfo(`<p class="mf-t">${esc(x.nome)}</p><p class="mf-d">${esc(TIPOS[x.tipo] || TIPOS.outro)}${x.morada ? ` · ${esc(x.morada)}` : ''}</p><a class="ref-usar" href="${comoChegar(x)}" target="_blank" rel="noopener">Como chegar</a>`),
      }));
    }
    if (camadas.encontro !== false) {
      const e = lerEncontro();
      [['perto', 1, 'Perto de casa'], ['longe', 2, 'Fora do bairro']].forEach(([id, n, nome]) => {
        const x = e[id];
        if (!x || !Number.isFinite(x.lat)) return;
        lista.push({
          lat: x.lat, lon: x.lon, classe: `pino-esc pino-${id}`, html: `<span>${n}</span>`, rotulo: `Ponto de encontro ${n}: ${x.nome}`,
          acao: () => mostrarInfo(`<p class="mf-t">Ponto de encontro ${n}: ${nome.toLowerCase()}</p><p class="mf-d">${esc(x.nome)}</p><a class="ref-usar" href="${comoChegar(x)}" target="_blank" rel="noopener">Como chegar</a>`),
        });
      });
    }
    if (camadas.cortes !== false) {
      cortesGuardados().forEach((c) => {
        const extremos = c.pontos.length > 1 ? [c.pontos[0], c.pontos[c.pontos.length - 1]] : [c.pontos[0]];
        extremos.forEach(([lon, lat]) => lista.push({
          lat, lon, classe: 'pino-corte', html: `<span>${icon('alert')}</span>`, rotulo: `Estrada cortada: ${c.titulo}`,
          acao: () => mostrarInfo(`<p class="mf-t">${esc(c.titulo)}</p>${c.descricao ? `<p class="mf-d">${esc(c.descricao)}</p>` : ''}<p class="mf-d">Desde ${quando(Date.parse(c.inicio))}${c.fim ? ` · até ${quando(Date.parse(c.fim))}` : ''}</p>`),
        }));
      });
    }
    if (camadas.fogos !== false) {
      (fogosGuardados()?.ocorrencias || []).forEach((o) => lista.push({
        lat: o.lat, lon: o.lon, classe: `pino-fogo${fogoAtivo(o) ? '' : ' fim'}`,
        html: `<span style="--cor:${esc(o.cor)}">${icon('fire')}</span>`, rotulo: `${tituloFogo(o)}, ${o.local}, ${o.estado}`,
        acao: () => mostrarInfo(`<p class="mf-t">${esc(tituloFogo(o))}</p><p class="mf-d">${esc(o.local)}${o.concelho ? ` · ${esc(o.concelho)}` : ''} · ${esc(o.estado)}</p><p class="mf-d">A ${kmFogo(o.km)} de Caranguejeira</p><a class="ref-usar" href="#/fogos">Ver nos fogos</a>`),
      }));
    }
    if (aqui) lista.push({ lat: aqui.lat, lon: aqui.lon, classe: 'pino-aqui', html: '' });
    mapa.pinos(lista);
  };

  zona.querySelectorAll('[data-camada]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.camada;
    camadas = { ...camadas, [id]: camadas[id] === false };
    guardarCamadas(camadas);
    b.setAttribute('aria-pressed', String(camadas[id] !== false));
    info.hidden = true;
    desenhar();
  }));
  zona.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => mapa.zoom(Number(b.dataset.zoom))));
  zona.querySelector('[data-tudo]').addEventListener('click', () => mapa.ajustarFreguesia());
  zona.querySelector('[data-aqui]').addEventListener('click', () => {
    if (!('geolocation' in navigator)) { msg.textContent = 'Este telemóvel não consegue mostrar a sua posição.'; return; }
    msg.textContent = 'A procurar a sua posição…';
    navigator.geolocation.getCurrentPosition((p) => {
      aqui = { lat: p.coords.latitude, lon: p.coords.longitude };
      mapa.centrar(aqui.lat, aqui.lon, 16);
      desenhar();
      msg.textContent = 'O ponto azul é onde está agora. A localização não é guardada nem enviada.';
    }, () => { msg.textContent = 'Não foi possível saber onde está. Verifique se a localização está ligada.'; },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
  });

  desenhar();
  mapa.ajustarFreguesia();
  atualizarCortes().then((mudou) => { if (mudou) desenhar(); });
}
