// Gera o mapa da freguesia que a app guarda no telemóvel (app/mapa/freguesia.json):
// estradas e caminhos, linhas de água, nomes dos lugares e o limite da freguesia, a partir
// do OpenStreetMap (dados ODbL: a app indica sempre "© OpenStreetMap").
//
// Os servidores de mosaicos do OpenStreetMap não permitem descarregar o mapa para usar sem
// rede; por isso a app desenha o seu próprio mapa com estes dados, que são poucos (só a
// freguesia e à volta). Não corre sozinho: volte a correr de vez em quando para atualizar.
//   node scripts/mapa.mjs

import { mkdirSync, writeFileSync } from 'node:fs';

const SAIDA = 'app/mapa/freguesia.json';
const RELACAO = 6546911; // limite da freguesia de Caranguejeira no OpenStreetMap
const MARGEM = { lat: 0.012, lon: 0.016 }; // um pouco à volta, para se ver o caminho para fora

const ESTRADAS = {
  motorway: 'a', trunk: 'a', motorway_link: 'a', trunk_link: 'a',
  primary: 'p', primary_link: 'p', secondary: 'p', secondary_link: 'p',
  tertiary: 's', tertiary_link: 's',
  unclassified: 'l', residential: 'l', living_street: 'l',
  track: 'c',
};

async function overpass(consulta) {
  const resposta = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'UPCC-Caranguejeira/1.0 (+https://upcc.pt)', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: consulta }),
    signal: AbortSignal.timeout(180000),
  });
  if (!resposta.ok) throw new Error(`Overpass: HTTP ${resposta.status}`);
  return resposta.json();
}

const r5 = (v) => Math.round(v * 1e5) / 1e5;
// Tira pontos quase em linha reta (menos de ~3 m de desvio): o ficheiro fica muito mais pequeno.
function simplificar(pontos, tol = 0.00003) {
  if (pontos.length < 3) return pontos;
  const dist = (p, a, b) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = dx * dx + dy * dy || 1e-12;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  const manter = new Array(pontos.length).fill(false);
  manter[0] = manter[pontos.length - 1] = true;
  const pilha = [[0, pontos.length - 1]];
  while (pilha.length) {
    const [i, j] = pilha.pop();
    let max = 0;
    let k = -1;
    for (let m = i + 1; m < j; m += 1) {
      const d = dist(pontos[m], pontos[i], pontos[j]);
      if (d > max) { max = d; k = m; }
    }
    if (k > 0 && max > tol) { manter[k] = true; pilha.push([i, k], [k, j]); }
  }
  return pontos.filter((_, i) => manter[i]);
}
const linha = (geom) => simplificar(geom.map((g) => [r5(g.lon), r5(g.lat)]));

const limite = await overpass(`[out:json][timeout:120];rel(${RELACAO});out geom;`);
const rel = limite.elements[0];
const b = rel.bounds;
const caixa = [b.minlat - MARGEM.lat, b.minlon - MARGEM.lon, b.maxlat + MARGEM.lat, b.maxlon + MARGEM.lon].map(r5);

const dados = await overpass(`[out:json][timeout:180];
(
  way["highway"~"^(${Object.keys(ESTRADAS).join('|')})$"](${caixa.join(',')});
  way["waterway"~"^(river|stream|canal)$"](${caixa.join(',')});
  way["natural"="water"](${caixa.join(',')});
  node["place"~"^(town|village|hamlet|locality|neighbourhood)$"](${caixa.join(',')});
);
out geom;`);

const mapa = {
  fonte: '© OpenStreetMap (ODbL)',
  gerado: new Date().toISOString().slice(0, 10),
  caixa: [caixa[1], caixa[0], caixa[3], caixa[2]], // [oeste, sul, este, norte]
  limite: rel.members.filter((m) => m.type === 'way' && m.geometry).map((m) => linha(m.geometry)),
  estradas: [],
  agua: [],
  lagos: [],
  lugares: [],
};

for (const e of dados.elements) {
  const t = e.tags || {};
  if (e.type === 'node') {
    if (t.name) mapa.lugares.push({ n: t.name, t: t.place, lat: r5(e.lat), lon: r5(e.lon) });
  } else if (t.highway && e.geometry) {
    const c = ESTRADAS[t.highway];
    if (c) mapa.estradas.push({ c, ...(t.name || t.ref ? { n: t.name || t.ref } : {}), p: linha(e.geometry) });
  } else if (t.waterway && e.geometry) {
    mapa.agua.push({ c: t.waterway === 'stream' ? 'r' : 'R', ...(t.name ? { n: t.name } : {}), p: linha(e.geometry) });
  } else if (t.natural === 'water' && e.geometry) {
    mapa.lagos.push({ p: linha(e.geometry) });
  }
}

// As estradas mais importantes por cima.
const ORDEM = 'claps';
mapa.estradas.sort((x, y) => ORDEM.indexOf(x.c) - ORDEM.indexOf(y.c));

mkdirSync('app/mapa', { recursive: true });
writeFileSync(SAIDA, `${JSON.stringify(mapa)}\n`);
console.log(`Mapa: ${mapa.estradas.length} estradas, ${mapa.agua.length} linhas de água, ${mapa.lagos.length} lagos, ${mapa.lugares.length} lugares.`);
