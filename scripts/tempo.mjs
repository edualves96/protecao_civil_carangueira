// Previsão do tempo para Caranguejeira (as coordenadas da freguesia, não a cidade de Leiria),
// do Open-Meteo, guardada em app/dados/tempo.json, que a app lê. Corre no GitHub Actions
// junto com os fogos, de 10 em 10 minutos (bem abaixo do limite de 10 000 pedidos por dia).
// Para testar no computador:  node scripts/tempo.mjs
//
// Termos do Open-Meteo: gratuito para uso não comercial; os dados são CC BY 4.0, por isso
// a app indica sempre "Open-Meteo.com" como fonte (https://open-meteo.com/en/terms).
// Os avisos, o risco de incêndio e os sismos continuam a vir do IPMA.

import { mkdirSync, writeFileSync } from 'node:fs';

const SAIDA = 'app/dados/tempo.json';
const CARANGUEJEIRA = { lat: 39.7438, lon: -8.7084 };
const HORAS = ['temperature_2m', 'precipitation', 'precipitation_probability', 'weather_code', 'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'is_day'];
const DIAS = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'precipitation_probability_max', 'wind_gusts_10m_max', 'wind_direction_10m_dominant'];

const url = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude: CARANGUEJEIRA.lat,
  longitude: CARANGUEJEIRA.lon,
  timezone: 'Europe/Lisbon',
  forecast_days: 5,
  hourly: HORAS.join(','),
  daily: DIAS.join(','),
});

const dados = { obtido: new Date().toISOString(), ok: false, dias: [], horas: [] };
const num = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);

try {
  const resposta = await fetch(url, {
    headers: { 'User-Agent': 'UPCC-Caranguejeira/1.0 (+https://upcc.pt)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  const j = await resposta.json();
  const d = j.daily || {};
  const h = j.hourly || {};
  dados.dias = (d.time || []).map((data, i) => ({
    data,
    codigo: d.weather_code?.[i] ?? null,
    max: num(d.temperature_2m_max?.[i]),
    min: num(d.temperature_2m_min?.[i]),
    mm: num(d.precipitation_sum?.[i]),
    chuva: num(d.precipitation_probability_max?.[i]),
    rajada: num(d.wind_gusts_10m_max?.[i]),
    dir: num(d.wind_direction_10m_dominant?.[i]),
  }));
  dados.horas = (h.time || []).map((quando, i) => ({
    quando,
    temp: num(h.temperature_2m?.[i]),
    codigo: h.weather_code?.[i] ?? null,
    mm: num(h.precipitation?.[i]),
    chuva: num(h.precipitation_probability?.[i]),
    vento: num(h.wind_speed_10m?.[i]),
    rajada: num(h.wind_gusts_10m?.[i]),
    dir: num(h.wind_direction_10m?.[i]),
    dia: h.is_day?.[i] === 1,
  })).filter((x) => x.temp !== null);
  dados.ok = dados.dias.length > 0 && dados.horas.length > 0;
  console.log(`Open-Meteo: ${dados.dias.length} dias e ${dados.horas.length} horas para Caranguejeira.`);
} catch (erro) {
  console.warn(`Não foi possível obter a previsão do Open-Meteo: ${erro.message}`);
}

mkdirSync('app/dados', { recursive: true });
writeFileSync(SAIDA, `${JSON.stringify(dados)}\n`);
