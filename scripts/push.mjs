// Notificações no telemóvel (Web Push): decide o que avisar e envia a quem as ativou na app.
//
// Corre no GitHub Actions de 10 em 10 minutos, depois de a app ser publicada (ver
// .github/workflows/pages.yml). Avisa de:
//   • fogo     um incêndio ativo a menos de 10 km de Caranguejeira (Fogos.pt, upcc.pt/dados/fogos.json)
//   • ipma     um aviso amarelo, laranja ou vermelho do IPMA para o distrito de Leiria
//   • chuva    chuva forte prevista para Caranguejeira nas próximas 12 horas (Open-Meteo,
//              upcc.pt/dados/tempo.json), quando o IPMA ainda não tem aviso de chuva
//   • unidade  os avisos escritos pela Unidade Local na administração
//   • relato   a mudança de estado de um relato, só para o telemóvel que o enviou
// Cada aviso é enviado uma vez (a lista do que já foi enviado fica no Supabase).
//
// Precisa de dois segredos do GitHub: PUSH_TOKEN (criado por supabase/notificacoes.sql) e
// VAPID_PRIVATE_KEY (a chave pública está em app/js/config.js). Sem eles, não faz nada.
//
// Para ver o que seria enviado agora, sem enviar nada nem precisar dos segredos:
//   node scripts/push.mjs --ensaio
// Para experimentar com dados inventados (fogos.json, tempo.json e ipma.json numa pasta):
//   node scripts/push.mjs --ensaio --dados=pasta

import { readFileSync } from 'node:fs';

const ENSAIO = process.argv.includes('--ensaio');
const DADOS = process.argv.find((a) => a.startsWith('--dados='))?.slice(8);
const SITE = 'https://upcc.pt/';
const IPMA_AVISOS = 'https://api.ipma.pt/open-data/forecast/warnings/warnings_www.json';
const AREA = 'LRA';            // distrito de Leiria, como em app/js/ipma.js
const PERTO_KM = 10;           // como em app/js/fogos.js
const CHUVA = [[40, 'Chuva extrema'], [20, 'Chuva muito forte'], [10, 'Chuva forte']]; // mm numa hora (tabela da chuva)
const HORAS_CHUVA = 12;
const HORA = 3600 * 1000;

const config = readFileSync(new URL('../app/js/config.js', import.meta.url), 'utf8');
const constante = (nome) => config.match(new RegExp(`${nome}\\s*=\\s*'([^']*)'`))?.[1] || '';
const SUPABASE_URL = constante('SUPABASE_URL');
const SUPABASE_CHAVE = constante('SUPABASE_CHAVE');
const VAPID_PUBLICA = constante('VAPID_PUBLICA');
const { PUSH_TOKEN, VAPID_PRIVATE_KEY } = process.env;

/* ---------- Datas e horas em Portugal ---------- */

const fmtPartes = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Lisbon', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'long',
});
const partes = (ms) => Object.fromEntries(fmtPartes.formatToParts(ms).map((p) => [p.type, p.value]));
const diaLisboa = (ms) => { const p = partes(ms); return `${p.year}-${p.month}-${p.day}`; };
const hora = (ms) => { const p = partes(ms); return `${p.hour}:${p.minute}`; };

// "2026-12-01T18:00" (hora de Portugal, como o IPMA e o Open-Meteo a dão) → milissegundos.
function horaPortugal(texto) {
  const [data, h = '00:00'] = String(texto).split('T');
  const [a, m, d] = data.split('-').map(Number);
  const [hh, mm] = h.split(':').map(Number);
  const comoUtc = Date.UTC(a, m - 1, d, hh, mm);
  const p = partes(comoUtc);
  const lido = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  return comoUtc - (lido - comoUtc);
}

const SEMANA = { Monday: 'segunda', Tuesday: 'terça', Wednesday: 'quarta', Thursday: 'quinta', Friday: 'sexta', Saturday: 'sábado', Sunday: 'domingo' };
function dia(ms, agora) {
  if (diaLisboa(ms) === diaLisboa(agora)) return 'hoje';
  if (diaLisboa(ms) === diaLisboa(agora + 24 * HORA)) return 'amanhã';
  return SEMANA[partes(ms).weekday] || diaLisboa(ms);
}
const quando = (ms, agora) => `${dia(ms, agora)} às ${hora(ms)}`;
function periodo(ini, fim, agora) {
  if (ini <= agora) return `até ${quando(fim, agora)}`;
  if (diaLisboa(ini) === diaLisboa(fim)) return `${dia(ini, agora)}, das ${hora(ini)} às ${hora(fim)}`;
  return `de ${quando(ini, agora)} até ${quando(fim, agora)}`;
}
const curto = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const km = (v) => `${String(v).replace('.', ',')} km`;
const ttl = (ate, agora, min = HORA, max = 24 * HORA) => Math.round(Math.min(max, Math.max(min, ate - agora)) / 1000);

/* ---------- Dados ---------- */

async function json(url) {
  const r = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}
const tentar = async (rotulo, fn) => {
  try { return await fn(); } catch (e) { console.log(`${rotulo}: não foi possível obter os dados (${e.message}).`); return null; }
};

/* ---------- O que avisar ---------- */

// Incêndios ativos perto, só com dados recentes (até 1 hora).
function avisosFogos(d, agora) {
  if (!d?.ok || agora - Date.parse(d.obtido) > HORA) return [];
  return (d.ocorrencias || [])
    .filter((o) => o.incendio && o.codigo > 0 && o.codigo <= 7 && o.km <= PERTO_KM)
    .map((o) => ({
      chave: `fogo:${o.id}`,
      tema: 'fogo',
      titulo: `Incêndio a ${km(o.km)} de Caranguejeira`,
      corpo: [
        `${o.natureza || 'Incêndio'}${o.local ? ` em ${o.local}` : ''}${o.concelho ? `, ${o.concelho}` : ''}.`,
        o.estado ? `${o.estado}${o.operacionais ? `, ${o.operacionais} operacionais` : ''}.` : '',
        'Siga as indicações das autoridades. Se vir fogo, ligue 112.',
      ].filter(Boolean).join(' '),
      url: '#/fogos',
      urgencia: 'high',
      ttl: ttl(agora + 2 * HORA, agora),
    }));
}

const NIVEIS = { yellow: ['amarelo', 1], orange: ['laranja', 2], red: ['vermelho', 3] };
const TIPOS = {
  'Precipitação': 'chuva forte', 'Vento': 'vento forte', 'Trovoada': 'trovoada', 'Tempo Quente': 'tempo quente',
  'Tempo Frio': 'tempo frio', 'Neve': 'neve', 'Nevoeiro': 'nevoeiro',
  // A agitação marítima só afeta a costa do distrito, não Caranguejeira (fica de fora).
};

// Avisos do IPMA que ainda não acabaram. Períodos seguidos do mesmo tipo e nível juntam-se num
// só, como na app; a chave é o início do período, para não repetir quando o IPMA o prolonga.
function periodosIpma(lista, agora) {
  const avisos = (lista || [])
    .filter((a) => a.idAreaAviso === AREA && NIVEIS[a.awarenessLevelID] && TIPOS[a.awarenessTypeName])
    .map((a) => ({ tipo: a.awarenessTypeName, nivel: a.awarenessLevelID, inicioTxt: a.startTime, ini: horaPortugal(a.startTime), fim: horaPortugal(a.endTime), texto: (a.text || '').trim() }))
    .sort((x, y) => x.ini - y.ini);
  const juntos = [];
  for (const a of avisos) {
    const antes = juntos.find((b) => b.tipo === a.tipo && b.nivel === a.nivel && b.fim === a.ini);
    if (antes) { antes.fim = a.fim; if (a.texto && !antes.texto.includes(a.texto)) antes.texto = `${antes.texto} ${a.texto}`.trim(); } else juntos.push({ ...a });
  }
  return juntos.filter((a) => a.fim > agora);
}

function avisosIpma(periodos, agora) {
  return periodos.map((a) => {
    const [cor, peso] = NIVEIS[a.nivel];
    return {
      chave: `ipma:${a.tipo}:${a.nivel}:${a.inicioTxt}`,
      tema: 'ipma',
      titulo: `Aviso ${cor} de ${TIPOS[a.tipo]}`,
      corpo: curto(`Distrito de Leiria, ${periodo(a.ini, a.fim, agora)}.${a.texto ? ` ${a.texto}` : ''}`, 220),
      url: '#/avisos',
      urgencia: peso >= 2 ? 'high' : 'normal',
      ttl: ttl(a.fim, agora),
    };
  });
}

// Chuva forte em Caranguejeira nas próximas horas, se o IPMA ainda não tiver aviso de chuva.
function avisosChuva(t, periodos, agora) {
  if (!t?.ok || agora - Date.parse(t.obtido) > 6 * HORA) return [];
  if (periodos.some((a) => a.tipo === 'Precipitação')) return [];
  const horas = (t.horas || [])
    .map((h) => ({ ms: horaPortugal(h.quando), mm: Number(h.mm) || 0 }))
    .filter((h) => h.ms >= agora - HORA && h.ms <= agora + HORAS_CHUVA * HORA);
  const pico = horas.reduce((m, h) => (h.mm > (m?.mm || 0) ? h : m), null);
  const nivel = pico && CHUVA.find(([limite]) => pico.mm > limite);
  if (!nivel) return [];
  return [{
    chave: `chuva:${diaLisboa(pico.ms)}:${nivel[0]}`,
    tema: 'chuva',
    titulo: `${nivel[1]} prevista em Caranguejeira`,
    corpo: `Até ${String(Math.round(pico.mm * 10) / 10).replace('.', ',')} mm numa hora, ${dia(pico.ms, agora)} por volta das ${hora(pico.ms)}. Evite as zonas que costumam inundar e nunca atravesse ruas alagadas.`,
    url: '#/avisos',
    urgencia: nivel[0] >= 20 ? 'high' : 'normal',
    ttl: ttl(pico.ms + HORA, agora),
  }];
}

const ESTADOS_RELATO = {
  em_curso: 'A Unidade Local está a tratar o relato que enviou.',
  resolvido: 'O relato que enviou foi dado como resolvido. Obrigado por ajudar.',
};

/* ---------- Supabase ---------- */

async function rpc(nome, corpo) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_CHAVE, Authorization: `Bearer ${SUPABASE_CHAVE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`${nome}: HTTP ${r.status} ${texto.slice(0, 200)}`);
  return texto ? JSON.parse(texto) : null;
}

/* ---------- Envio ---------- */

async function principal() {
  const agora = Date.now();
  const configurado = Boolean(PUSH_TOKEN && VAPID_PRIVATE_KEY && VAPID_PUBLICA && SUPABASE_URL && SUPABASE_CHAVE);
  if (!configurado && !ENSAIO) {
    console.log('Notificações: falta o segredo PUSH_TOKEN ou VAPID_PRIVATE_KEY (ou a chave pública em config.js). Nada a enviar.');
    return;
  }

  const local = (nome) => JSON.parse(readFileSync(`${DADOS}/${nome}`, 'utf8'));
  const [fogos, tempo, ipma] = await Promise.all([
    tentar('Fogos', async () => (DADOS ? local('fogos.json') : json(`${SITE}dados/fogos.json?t=${agora}`))),
    tentar('Tempo', async () => (DADOS ? local('tempo.json') : json(`${SITE}dados/tempo.json?t=${agora}`))),
    tentar('IPMA', async () => (DADOS ? local('ipma.json') : json(IPMA_AVISOS))),
  ]);
  const periodos = periodosIpma(ipma, agora);
  const automaticos = [...avisosFogos(fogos, agora), ...avisosIpma(periodos, agora), ...avisosChuva(tempo, periodos, agora)];

  const ciclo = configurado
    ? await rpc('push_ciclo', { p_token: PUSH_TOKEN })
    : { subscricoes: [], enviados: [], avisos: [], relatos: [] };
  const jaEnviados = new Set(ciclo.enviados || []);
  const novos = automaticos.filter((a) => !jaEnviados.has(a.chave));

  // Cada mensagem: a quem vai e o que leva.
  const mensagens = [];
  for (const a of novos) mensagens.push({ ...a, para: (s) => s.temas.includes(a.tema) });
  for (const a of ciclo.avisos || []) {
    mensagens.push({
      aviso: a.id, tema: 'unidade', titulo: a.titulo, corpo: a.texto, url: '#/', urgencia: 'high', ttl: 24 * 3600,
      chave: `unidade:${a.id}`, para: (s) => s.temas.includes('unidade'),
    });
  }
  for (const r of ciclo.relatos || []) {
    if (!ESTADOS_RELATO[r.estado]) continue;
    mensagens.push({
      tema: 'relato', titulo: 'O seu relato', corpo: ESTADOS_RELATO[r.estado], url: '#/reportar', urgencia: 'normal', ttl: 7 * 24 * 3600,
      chave: `relato:${r.id}:${r.estado}`, para: (s) => s.temas.includes('relato') && (s.relatos || []).includes(r.id),
    });
  }

  if (ENSAIO) {
    console.log(`Ensaio (${configurado ? 'com' : 'sem'} ligação ao Supabase). ${mensagens.length} mensagem(ns) por enviar:`);
    for (const m of mensagens) console.log(`- [${m.tema}] ${m.titulo} — ${m.corpo} (${m.url})`);
    if (!automaticos.length) console.log('(sem incêndios perto, avisos do IPMA nem chuva forte prevista)');
    return;
  }

  const { default: webpush } = await import('web-push');
  webpush.setVapidDetails(SITE.replace(/\/$/, ''), VAPID_PUBLICA, VAPID_PRIVATE_KEY);
  const mortas = new Set();
  let erros = 0;
  let ultimoErro = '';

  async function enviar(s, m) {
    if (mortas.has(s.endpoint)) return false;
    const carga = JSON.stringify({ t: m.titulo, b: m.corpo, u: m.url, tag: m.chave });
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: m.ttl, urgency: m.urgencia });
      return true;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) mortas.add(s.endpoint); // o telemóvel desligou ou desinstalou
      else {
        erros += 1;
        ultimoErro = `${e.statusCode ? `HTTP ${e.statusCode}` : e.message}${e.body ? ` ${String(e.body).trim().slice(0, 120)}` : ''}`;
        console.log(`Envio falhou (${ultimoErro}).`);
      }
      return false;
    }
  }

  const subs = ciclo.subscricoes || [];
  const resumo = [];
  const avisosFeitos = [];
  let enviadas = 0;
  for (const m of mensagens) {
    const alvo = subs.filter(m.para);
    let ok = 0;
    for (let i = 0; i < alvo.length; i += 20) {
      const r = await Promise.all(alvo.slice(i, i + 20).map((s) => enviar(s, m)));
      ok += r.filter(Boolean).length;
    }
    enviadas += ok;
    if (m.aviso) avisosFeitos.push({ id: m.aviso, enviados: ok });
    resumo.push(`[${m.tema}] ${m.titulo}: ${ok} de ${alvo.length}`);
  }

  const conclusao = {
    p_token: PUSH_TOKEN,
    p_chaves: novos.map((a) => a.chave),
    p_avisos: avisosFeitos,
    p_relatos: ciclo.relatos || [],
    p_remover: [...mortas],
  };
  const estado = { inscritos: subs.length, mensagens: mensagens.length, enviadas, erros, ultimo_erro: ultimoErro || null, apagadas: mortas.size };
  try {
    await rpc('push_concluir', { ...conclusao, p_resumo: estado });
  } catch (e) {
    // Base de dados ainda sem o resumo (notificacoes.sql antigo): marca na mesma, sem ele,
    // para nunca voltar a enviar o que já foi enviado.
    if (!/PGRST202|HTTP 404/.test(e.message)) throw e;
    await rpc('push_concluir', conclusao);
  }
  console.log(`Notificações: ${subs.length} telemóvel(is) inscrito(s), ${mensagens.length} mensagem(ns), ${mortas.size} inscrição(ões) apagada(s), ${erros} erro(s).`);
  for (const r of resumo) console.log(`  ${r}`);
}

principal().catch((e) => {
  console.error(`Notificações: ${e.message}`);
  process.exitCode = 1;
});
