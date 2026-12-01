// Previsão do tempo para Caranguejeira, do Open-Meteo (modelos meteorológicos para as
// coordenadas da freguesia). O GitHub vai buscá-la de 10 em 10 minutos e publica
// app/dados/tempo.json; a última cópia fica no telemóvel para se ver sem rede.
// Se faltar (ou tiver mais de 6 horas), a app volta à previsão do IPMA para Leiria.

import { ler, guardar } from './store.js';
import { dia, hora, horaPortugal, quando } from './ipma.js';

const URL_DADOS = 'dados/tempo.json';
export const SITE_OPEN_METEO = 'https://open-meteo.com/';
const VALIDADE = 6 * 3600e3;

let pedido = null;
let ultimaTentativa = 0;

export const meteoGuardado = () => ler('meteo', null);

export function atualizarMeteo() {
  if (pedido) return pedido;
  if (Date.now() - ultimaTentativa < 60 * 1000) return Promise.resolve(false);
  ultimaTentativa = Date.now();
  pedido = fetch(URL_DADOS, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !d.ok || !Array.isArray(d.dias) || !Array.isArray(d.horas)) return false;
      const antes = meteoGuardado();
      guardar('meteo', d);
      return !antes || antes.obtido !== d.obtido;
    })
    .catch(() => false)
    .finally(() => { pedido = null; });
  return pedido;
}

export function meteoValido(agora = Date.now()) {
  const d = meteoGuardado();
  const obtido = d?.obtido ? Date.parse(d.obtido) : NaN;
  return Boolean(d?.ok && agora - obtido <= VALIDADE);
}

export const meteoObtido = () => {
  const d = meteoGuardado();
  return d?.obtido ? `Atualizado ${quando(Date.parse(d.obtido))}` : '';
};

// Códigos de tempo da OMM (os que o Open-Meteo usa), em português corrente, com o ícone.
const TEMPO = {
  0: ['Céu limpo', 'sol'],
  1: ['Céu pouco nublado', 'solnuvem'],
  2: ['Céu parcialmente nublado', 'solnuvem'],
  3: ['Céu muito nublado', 'nuvem'],
  45: ['Nevoeiro', 'nevoeiro'],
  48: ['Nevoeiro com geada', 'nevoeiro'],
  51: ['Chuvisco fraco', 'chuva'],
  53: ['Chuvisco', 'chuva'],
  55: ['Chuvisco forte', 'chuva'],
  56: ['Chuvisco gelado', 'chuva'],
  57: ['Chuvisco gelado', 'chuva'],
  61: ['Chuva fraca', 'chuva'],
  63: ['Chuva moderada', 'chuva'],
  65: ['Chuva forte', 'chuva'],
  66: ['Chuva gelada', 'chuva'],
  67: ['Chuva gelada forte', 'chuva'],
  71: ['Neve fraca', 'snow'],
  73: ['Neve', 'snow'],
  75: ['Neve forte', 'snow'],
  77: ['Grãos de neve', 'snow'],
  80: ['Aguaceiros fracos', 'chuva'],
  81: ['Aguaceiros', 'chuva'],
  82: ['Aguaceiros fortes', 'chuva'],
  85: ['Aguaceiros de neve', 'snow'],
  86: ['Aguaceiros de neve fortes', 'snow'],
  95: ['Trovoada', 'trovoada'],
  96: ['Trovoada com granizo', 'trovoada'],
  99: ['Trovoada com granizo forte', 'trovoada'],
};
const tempo = (codigo) => TEMPO[codigo] || ['Sem informação', 'nuvem'];

// Direção de onde vem o vento (graus) em palavras: "de noroeste".
const DE_ONDE = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
const deOnde = (graus) => (Number.isFinite(graus) ? DE_ONDE[Math.round(graus / 45) % 8] : '');

const msDoDia = (data) => horaPortugal(`${data}T12:00`);
const diasDesde = (data, agora) => {
  const [a, m, d] = data.split('-').map(Number);
  const hoje = horaPortugal(new Date(agora).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' }) + 'T00:00');
  return Math.round((horaPortugal(`${a}-${m}-${d}T00:00`) - hoje) / 864e5);
};

// Hoje e os dias seguintes, com a mesma forma da previsão do IPMA (ver ipma.js).
export function diasMeteo(agora = Date.now(), quantos = 4) {
  const d = meteoGuardado();
  if (!d?.dias) return [];
  return d.dias
    .map((x) => {
      const [texto, icone] = tempo(x.codigo);
      const nome = dia(msDoDia(x.data), agora);
      const deo = deOnde(x.dir);
      const vento = Number.isFinite(x.rajada) ? `Vento${deo ? ` de ${deo}` : ''}, rajadas até ${Math.round(x.rajada)} km/h` : '';
      return {
        data: x.data, min: x.min, max: x.max, chuva: x.chuva, mm: x.mm, rajada: x.rajada,
        texto, icone, vento, dias: diasDesde(x.data, agora),
        nome: nome.charAt(0).toUpperCase() + nome.slice(1),
      };
    })
    .filter((x) => x.dias >= 0)
    .slice(0, quantos);
}

// As horas de um dia, com a mesma forma de horasDoDia (ipma.js), mais a chuva em mm e as rajadas.
export function horasMeteo(data) {
  const d = meteoGuardado();
  if (!d?.horas) return [];
  return d.horas
    .filter((x) => x.quando.startsWith(data))
    .map((x) => {
      const ms = horaPortugal(x.quando);
      const [texto, cena] = tempo(x.codigo);
      const noite = !x.dia;
      const icone = noite && cena === 'sol' ? 'lua' : noite && cena === 'solnuvem' ? 'luanuvem' : cena;
      return {
        ms, hora: hora(ms), h: Number(x.quando.slice(11, 13)), temp: x.temp, texto, cena, icone, noite,
        chuva: x.chuva, mm: x.mm, rajada: x.rajada,
      };
    });
}
