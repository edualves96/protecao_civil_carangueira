// Tabelas de referência (chuva, vento, risco de incêndio): para cada nível, o que pode
// acontecer e os cuidados a ter. O conteúdo está em app/conteudo/tabelas.json e edita-se
// no Pages CMS. Uma tabela só aparece depois de a Unidade Local a marcar como revista;
// antes disso, vê-se com ?rever no endereço (por exemplo upcc.pt/?rever#/avisos).

import { conteudo, esc } from './conteudo.js';
import { icon } from './icons.js';
import { risco as fonteRisco, riscoHoje } from './ipma.js';

export const aRever = () => /[?&]rever\b/.test(location.search);

export function tabela(id) {
  const t = (conteudo.tabelas?.tabelas || []).find((x) => x && x.id === id);
  return t && (t.revisto || aRever()) ? t : null;
}

// Nível da tabela para um valor: os limites são os das linhas, pela mesma ordem.
// Chuva: acima de cada limite (mm por hora). Vento: os avisos do IPMA para as rajadas, em
// km/h inteiros, a partir de cada limite (70 a 90 amarelo, 91 a 130 laranja, 131 ou mais vermelho).
const LIMITES = { chuva: [2.5, 10, 20, 40], vento: [70, 91, 131] };
const NOMES = {
  chuva: ['Chuva fraca', 'Chuva moderada', 'Chuva forte', 'Chuva muito forte', 'Chuva extrema'],
  vento: ['Rajadas', 'Rajadas fortes (aviso amarelo)', 'Rajadas muito fortes (aviso laranja)', 'Rajadas extremas (aviso vermelho)'],
};
// Devolve { i, nome, cuidados } ou null quando não há chuva (menos de 0,1 mm).
export function nivel(id, valor) {
  if (!(valor > 0) || (id === 'chuva' && valor < 0.1)) return null;
  const i = id === 'vento'
    ? LIMITES.vento.filter((l) => Math.round(valor) >= l).length
    : LIMITES[id].filter((l) => valor > l).length;
  const linha = tabela(id)?.linhas?.[i];
  return { i, nome: NOMES[id][i], cuidados: linha?.cuidados || '', ancora: linha ? `tab-${id}-${i}` : '' };
}

/* ---------- Risco de incêndio de hoje ---------- */

export function riscoDeHoje() {
  return riscoHoje(fonteRisco.guardado());
}

export function blocoRisco() {
  const r = riscoDeHoje();
  if (!r) return '';
  const linha = tabela('incendio')?.linhas?.[r.nivel - 1];
  return `
    <section class="guia-sec" aria-labelledby="risco-t">
      <h2 class="sh" id="risco-t">Risco de incêndio hoje</h2>
      <p class="risco"><span class="risco-cor" style="--cor:${r.cor}" aria-hidden="true"></span><b>${r.nome}</b><span>${r.nivel} de 5, no concelho de Leiria</span></p>
      ${linha?.cuidados ? `<p class="risco-cuidado">${esc(linha.cuidados)}</p>` : ''}
      <p class="nota">Calculado todos os dias pelo IPMA.</p>
    </section>`;
}

/* ---------- As tabelas ---------- */

function linhaTabela(t, l, i) {
  return `
    <li class="tab-l" id="tab-${esc(t.id)}-${i}">
      <p class="tab-v"><b>${esc(l.nivel)}</b><span>${esc(l.valor)}</span></p>
      ${l.consequencias ? `<p class="tab-c"><span class="tab-r">O que pode acontecer</span>${esc(l.consequencias)}</p>` : ''}
      ${l.cuidados ? `<p class="tab-c"><span class="tab-r">Cuidados a ter</span>${esc(l.cuidados)}</p>` : ''}
    </li>`;
}

export function corpoTabelas() {
  const dados = conteudo.tabelas || {};
  const visiveis = (dados.tabelas || []).filter((t) => t && t.id && (t.revisto || aRever()));
  if (!visiveis.length) return '';
  return `
    <section class="guia-sec" aria-labelledby="tabs-t">
      <h2 class="sh" id="tabs-t">O que esperar e o que fazer</h2>
      ${dados.intro ? `<p class="nota">${esc(dados.intro)}</p>` : ''}
      ${visiveis.map((t) => `
        <details class="tab" id="tab-${esc(t.id)}">
          <summary class="tab-s">${esc(t.titulo)}${t.revisto ? '' : ' <span class="tab-rever">Por rever</span>'}${icon('chev', 'i chev')}</summary>
          <ul class="tab-ls">${(t.linhas || []).map((l, i) => linhaTabela(t, l, i)).join('')}</ul>
          ${t.fonte ? `<p class="nota tab-f">${esc(t.fonte)}</p>` : ''}
        </details>`).join('')}
    </section>`;
}

// Abre a tabela e mostra a linha pedida (por exemplo a partir da régua das horas).
export function mostrarLinha(raiz, ancora) {
  const el = raiz.querySelector(`#${CSS.escape(ancora)}`);
  if (!el) return;
  el.closest('details').open = true;
  el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  el.classList.remove('foco'); void el.offsetWidth; el.classList.add('foco');
}
