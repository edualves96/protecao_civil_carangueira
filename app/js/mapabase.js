// O mapa da freguesia guardado na app (app/mapa/freguesia.json, gerado por scripts/mapa.mjs
// a partir do OpenStreetMap): estradas, caminhos, linhas de água, lugares e o limite.
// O service worker guarda-o com a app, por isso funciona sem internet.

let pedido = null;
let mapa = null;

export function carregarMapa() {
  if (!pedido) {
    pedido = fetch('mapa/freguesia.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => { mapa = m && Array.isArray(m.estradas) ? m : null; return mapa; })
      .catch(() => null);
  }
  return pedido;
}

export const mapaCarregado = () => mapa;
