// SOS Ambiente e Território (SEPNA, da GNR): o que é, quando contactar, a linha e o formulário.
// O formulário é do site da GNR e não aceita dados de outras apps. Por isso a pessoa escreve
// aqui primeiro (com a localização, se quiser) e a app copia o texto para o colar lá.
// O rascunho fica só neste telemóvel.

import { conteudo, esc, paraTel, ligacaoSegura } from './conteudo.js';
import { icon } from './icons.js';
import { ler, guardar } from './store.js';
import { ondeFica } from './localizacao.js';
import { carregarMapa } from './mapabase.js';
import { pedirLocalizacao } from './autorizacoes.js';

const CHAVE = 'sepna-rascunho';

export function corpoSepna() {
  const t = conteudo.textos?.sepna || {};
  const tel = String(t.telefone || '').trim();
  const form = ligacaoSegura(t.formulario);
  return `
    <div data-sepna>
      ${t.intro ? `<p class="intro">${esc(t.intro)}</p>` : ''}
      ${tel ? `<a class="av-b av-b1 sepna-ligar" href="tel:${paraTel(tel)}">${icon('phone')}<span>Ligar ${esc(tel)}<small>Linha SOS Ambiente e Território, 24 horas</small></span></a>` : ''}
      ${t.urgente ? `<p class="av-112">${esc(t.urgente).replace('112', '<a href="tel:112">112</a>')}</p>` : ''}

      ${(t.quando || []).length ? `
      <section class="guia-sec" aria-labelledby="sepna-q">
        <h2 class="sh" id="sepna-q">Quando contactar</h2>
        <ul class="pontos">${t.quando.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>
      </section>` : ''}

      ${form ? `
      <section class="guia-sec" aria-labelledby="sepna-f">
        <h2 class="sh" id="sepna-f">Enviar pelo formulário da GNR</h2>
        <p class="nota">O formulário está no site da GNR. Escreva aqui primeiro o que viu: a app copia o texto para o colar lá, na descrição.</p>
        <label class="fld">
          <span class="fld-r">O que viu, onde e quando</span>
          <textarea rows="5" data-sepna-texto placeholder="Por exemplo: entulho deixado na berma da estrada, junto à ponte, desde ontem."></textarea>
        </label>
        <button class="av-repor" type="button" data-sepna-local>${icon('alvo')} Juntar a minha localização</button>
        <p class="mapa-msg" aria-live="polite" data-sepna-msg></p>
        <a class="av-b av-b1" href="${esc(form)}" target="_blank" rel="noopener" data-sepna-abrir>${icon('external')}<span>Copiar o texto e abrir o formulário<small>No formulário, toque na descrição e escolha Colar</small></span></a>
        <p class="fld-a av-dica">A app não envia nada à GNR: quem envia é o formulário deles. O texto fica guardado só neste telemóvel até o apagar.</p>
      </section>` : ''}
    </div>`;
}

export function montarSepna(raiz) {
  const zona = raiz.querySelector('[data-sepna]');
  const caixa = zona?.querySelector('[data-sepna-texto]');
  if (!caixa) return;
  const msg = zona.querySelector('[data-sepna-msg]');
  carregarMapa();
  caixa.value = ler(CHAVE, '') || '';
  caixa.addEventListener('input', () => guardar(CHAVE, caixa.value));

  zona.querySelector('[data-sepna-local]').addEventListener('click', () => pedirLocalizacao('sepna', {
    sim: juntarLocal,
    nao: () => { msg.textContent = 'Pode escrever o sítio no texto.'; },
  }));

  function juntarLocal() {
    if (!('geolocation' in navigator)) { msg.textContent = 'Este telemóvel não consegue dar a posição.'; return; }
    msg.textContent = 'A procurar a sua posição…';
    navigator.geolocation.getCurrentPosition((p) => {
      const pos = { lat: p.coords.latitude, lon: p.coords.longitude };
      const linha = `Local: ${ondeFica(pos)}. Coordenadas: ${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)}.`;
      caixa.value = caixa.value.trim() ? `${caixa.value.trim()}\n${linha}` : linha;
      guardar(CHAVE, caixa.value);
      msg.textContent = 'Localização juntada ao texto.';
    }, (erro) => {
      msg.textContent = erro.code === 1
        ? 'A localização está desligada para esta app. Pode escrever o sítio no texto.'
        : 'Não foi possível saber a posição. Pode escrever o sítio no texto.';
    }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 60000 });
  }

  // O formulário abre-se pela própria ligação (não é bloqueado); o texto copia-se ao mesmo tempo.
  zona.querySelector('[data-sepna-abrir]').addEventListener('click', () => {
    const texto = caixa.value.trim();
    if (!texto) return;
    navigator.clipboard?.writeText(texto)
      .then(() => { msg.textContent = 'Texto copiado. No formulário, toque na descrição e escolha Colar.'; })
      .catch(() => { msg.textContent = 'Não foi possível copiar. Selecione o texto e copie-o com o menu do telemóvel.'; });
  });
}
