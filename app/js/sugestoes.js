// Sugestões para a app: qualquer pessoa escreve o que gostava de ver. A Unidade Local lê-as e
// decide; depois de decididas, ficam à vista de todos como "Aprovada" ou "Não aprovada",
// sempre sem o nome de quem as fez (a app nem pede nome). Quem enviou vê as suas ainda por
// decidir, pelo código guardado neste telemóvel.

import { esc } from './conteudo.js';
import { icon } from './icons.js';
import { ler, guardar } from './store.js';
import { pedir, servidorConfigurado, semRede } from './servidor.js';
import { quando } from './ipma.js';

const MINHAS = 'sugestoes-minhas';
const lerMinhas = () => ler(MINHAS, []) || [];
const ESTADOS = { em_analise: 'Em análise', aprovada: 'Aprovada', nao_aprovada: 'Não aprovada' };

const linha = (s, minha = false) => `
  <li class="sug-l">
    <p class="sug-t">${esc(s.texto)}</p>
    <p class="sug-m"><span class="rel-e sug-${esc(s.estado)}">${ESTADOS[s.estado] || ''}</span>${minha ? '<span>A sua sugestão</span>' : ''}${s.decidido_em ? `<span>${quando(Date.parse(s.decidido_em))}</span>` : ''}</p>
    ${s.resposta ? `<p class="sug-r"><b>Resposta da Unidade Local:</b> ${esc(s.resposta)}</p>` : ''}
  </li>`;

export function corpoSugestoes() {
  if (!servidorConfigurado()) {
    return '<div class="soon"><h2 class="soon-k">Em preparação</h2><p class="soon-t">Em breve vai poder deixar sugestões para a app.</p></div>';
  }
  return `
    <div data-sug>
      <p class="intro">O que gostava de ver nesta app? A Unidade Local de Proteção Civil lê todas as sugestões. Depois de decididas, aparecem aqui como aprovadas ou não aprovadas, sem dizer quem as fez.</p>
      <form class="sug-form" data-sug-form novalidate>
        <label class="fld">
          <span class="fld-r">A sua sugestão</span>
          <textarea rows="4" maxlength="1000" data-sug-texto placeholder="Por exemplo: avisos quando há cortes de água na freguesia."></textarea>
        </label>
        <label class="vh" aria-hidden="true">Não preencher<input type="text" name="website" tabindex="-1" autocomplete="off" data-mel></label>
        <p class="rel-erro-msg" role="alert" data-sug-erro></p>
        <button type="submit" class="av-b av-b1" data-sug-enviar>${icon('mensagem')}<span>Enviar a sugestão</span></button>
        <p class="fld-a av-dica">Não escreva dados pessoais: as sugestões decididas ficam públicas. <a href="#/privacidade">Como são usadas</a>.</p>
      </form>
      <p class="rel-ok" role="status" data-sug-ok hidden></p>
      <div data-sug-minhas></div>
      <section class="guia-sec" aria-labelledby="sug-dec-t">
        <h2 class="sh" id="sug-dec-t">Sugestões decididas</h2>
        <div data-sug-lista><p class="nota">A carregar…</p></div>
      </section>
    </div>`;
}

export function montarSugestoes(raiz) {
  const zona = raiz.querySelector('[data-sug]');
  if (!zona) return;
  const listaEl = zona.querySelector('[data-sug-lista]');
  const minhasEl = zona.querySelector('[data-sug-minhas]');

  const mostrarMinhas = (porDecidir) => {
    minhasEl.innerHTML = porDecidir.length ? `
      <section class="guia-sec" aria-labelledby="sug-minhas-t">
        <h2 class="sh" id="sug-minhas-t">As suas sugestões por decidir</h2>
        <ul class="sug-lista">${porDecidir.map((s) => linha(s, true)).join('')}</ul>
      </section>` : '';
  };

  async function carregar() {
    try {
      const decididas = await pedir('/rest/v1/sugestoes?select=id,texto,estado,resposta,decidido_em&estado=neq.em_analise&order=decidido_em.desc.nullslast&limit=100');
      const ids = new Set(lerMinhas().map((m) => m.id));
      listaEl.innerHTML = decididas.length
        ? `<ul class="sug-lista">${decididas.map((s) => linha(s, ids.has(s.id))).join('')}</ul>`
        : '<p class="nota">Ainda não há sugestões decididas.</p>';
      // As minhas que ainda não estão decididas.
      const decididasIds = new Set(decididas.map((s) => s.id));
      const porDecidir = [];
      for (const m of lerMinhas().filter((x) => !decididasIds.has(x.id)).slice(0, 10)) {
        try {
          const [r] = await pedir('/rest/v1/rpc/estado_sugestao', { metodo: 'POST', corpo: { codigo: m.id } });
          if (r && r.estado === 'em_analise') porDecidir.push({ ...m, estado: 'em_analise' });
        } catch { break; }
      }
      mostrarMinhas(porDecidir);
    } catch (erro) {
      listaEl.innerHTML = `<p class="nota">${semRede(erro) ? 'Sem internet: as sugestões aparecem quando houver rede.' : 'Não foi possível carregar as sugestões.'}</p>`;
    }
  }
  carregar();

  zona.querySelector('[data-sug-form]').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = zona.querySelector('[data-sug-erro]');
    const caixa = zona.querySelector('[data-sug-texto]');
    const texto = caixa.value.trim();
    erro.textContent = '';
    if (texto.length < 5) { erro.textContent = 'Escreva a sua sugestão, em poucas palavras.'; caixa.focus(); return; }
    if (zona.querySelector('[data-mel]').value) return;
    const botao = zona.querySelector('[data-sug-enviar]');
    botao.disabled = true;
    const id = crypto.randomUUID();
    try {
      await pedir('/rest/v1/sugestoes', { metodo: 'POST', corpo: { id, texto }, cabecalhos: { Prefer: 'return=minimal' } });
      guardar(MINHAS, [{ id, texto, criado: Date.now() }, ...lerMinhas()].slice(0, 50));
      caixa.value = '';
      const ok = zona.querySelector('[data-sug-ok]');
      ok.hidden = false;
      ok.innerHTML = `${icon('check')}<span><b>Obrigado pela sugestão.</b> Vai aparecer aqui quando for decidida.</span>`;
      carregar();
    } catch (e) {
      erro.textContent = semRede(e) ? 'Sem internet. Tente outra vez quando houver rede.' : `Não foi possível enviar: ${e.message}`;
    } finally {
      botao.disabled = false;
    }
  });
}
