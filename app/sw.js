// Service worker: guarda a app para funcionar sem internet.
// Estratégia: rede primeiro (para ter sempre a versão mais recente) e, sem rede, a cópia guardada.
// Ao publicar uma nova versão, atualize VERSAO para renovar a cópia guardada.

const VERSAO = '0.16.3';
const CACHE = `pcc-${VERSAO}`;

const FICHEIROS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/screens.js',
  'js/install.js',
  'js/icons.js',
  'js/store.js',
  'js/conteudo.js',
  'js/figuras.js',
  'js/kit.js',
  'js/mochila.js',
  'js/plano.js',
  'js/mapa.js',
  'js/fogos.js',
  'js/imprimir.js',
  'js/copia.js',
  'js/versao.js',
  'js/simulacro.js',
  'js/quiz.js',
  'js/ipma.js',
  'js/localizacao.js',
  'js/tempo.js',
  'js/sepna.js',
  'js/meteo.js',
  'js/mapabase.js',
  'js/mapafreguesia.js',
  'js/config.js',
  'js/servidor.js',
  'js/relatos.js',
  'js/sugestoes.js',
  'js/admin.js',
  'js/autorizacoes.js',
  'js/notificacoes.js',
  'js/assistente.js',
  'mapa/freguesia.json',
  'conteudo/kit.json',
  'conteudo/mochila.json',
  'conteudo/carro.json',
  'conteudo/pontos.json',
  'conteudo/quiz.json',
  'conteudo/contactos.json',
  'conteudo/guias.json',
  'conteudo/textos.json',
  'conteudo/tabelas.json',
  'js/tabelas.js',
  'fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  'fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  'fonts/barlow-semi-condensed-latin-500-normal.woff2',
  'fonts/barlow-semi-condensed-latin-600-normal.woff2',
  'fonts/barlow-semi-condensed-latin-700-normal.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'img/logo-protecao-civil.png',
  'img/mascote.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(FICHEIROS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(
        chaves.filter((k) => k.startsWith('pcc-') && k !== CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const pedido = e.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // "no-cache": confirma sempre com o servidor, para nunca misturar ficheiros
      // de versões diferentes logo a seguir a uma publicação.
      const resposta = await fetch(pedido, { cache: 'no-cache' });
      if (resposta.ok) cache.put(pedido, resposta.clone());
      return resposta;
    } catch {
      const guardada = await cache.match(pedido, { ignoreSearch: true });
      if (guardada) return guardada;
      if (pedido.mode === 'navigate') {
        const inicio = await cache.match('index.html');
        if (inicio) return inicio;
      }
      return Response.error();
    }
  })());
});

/* ---------- Notificações (enviadas por scripts/push.mjs) ---------- */

// A mensagem chega cifrada e o navegador decifra-a: { t: título, b: texto, u: "#/ecrã", tag }.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { b: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.t || 'Proteção Civil Caranguejeira', {
    body: d.b || '',
    icon: 'icons/icon-192.png',
    tag: d.tag || undefined,
    renotify: Boolean(d.tag), // um aviso reenviado volta a tocar, mesmo que o anterior ainda lá esteja
    lang: 'pt-PT',
    data: { rota: /^#\//.test(d.u || '') ? d.u : '#/' },
  }));
});

// Toque na notificação: abre a app no ecrã do aviso (ou muda para ele, se já estiver aberta).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const rota = e.notification.data?.rota || '#/';
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const janela = janelas.find((j) => j.url.startsWith(self.registration.scope));
    if (janela) {
      await janela.focus();
      janela.postMessage({ tipo: 'abrir', rota });
      return;
    }
    await self.clients.openWindow(new URL(rota, self.registration.scope).href);
  })());
});
