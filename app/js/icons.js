// Ícones de traço simples (24×24). Desenhados para a app.

const PONTO = 'fill="currentColor" stroke="none"';
export const NUVEM = 'M7.5 19.5a4.5 4.5 0 0 1-.6-8.96 5.5 5.5 0 0 1 10.6-1.3A4.6 4.6 0 0 1 17 19.5z';
const NUVEM_CIMA = 'M7.5 14.5a4 4 0 0 1-.5-7.97 5 5 0 0 1 9.7-1.2A4.1 4.1 0 0 1 16.8 14.5z';
const NUVEM_DIREITA = 'M9.5 20a3.8 3.8 0 0 1-.5-7.57 4.8 4.8 0 0 1 9.2-.9A4 4 0 0 1 18 20z';

const P = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  // Ícones das categorias do kit
  gota: '<path d="M12 3c3.6 4.3 6 7.7 6 10.8a6 6 0 0 1-12 0C6 10.7 8.4 7.3 12 3z"/><path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.4"/>',
  socorro: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5.2A1.2 1.2 0 0 1 10.2 4h3.6A1.2 1.2 0 0 1 15 5.2V7M12 10.5v6M9 13.5h6"/>',
  lanterna: '<path d="M7 3h10v3l-2.5 4V21h-5V10L7 6z"/><path d="M7 6h10M12 13.5v2.5"/>',
  documento: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h4"/>',
  roupa: '<path d="M9 4 4 6.5l1.8 4.2L8 9.8V20h8V9.8l2.2.9L20 6.5 15 4a3 3 0 0 1-6 0z"/>',
  ferramenta: '<path d="M15.5 3.5a4.5 4.5 0 0 0-4.3 5.9L4 16.6 7.4 20l7.2-7.2a4.5 4.5 0 0 0 5.9-4.3l-2.8 1.1-2.2-2.2z"/>',
  caixa: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
  coracao: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.1 4.1 0 0 1 12 7.4a4.1 4.1 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/>',
  mochila: '<path d="M9 6V4.8A1.8 1.8 0 0 1 10.8 3h2.4A1.8 1.8 0 0 1 15 4.8V6"/><rect x="5" y="6" width="14" height="15" rx="4"/><path d="M8.5 14h7v4h-7zM8.5 10.5h7"/>',
  baixo: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  pessoas: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9.5" r="2.6"/><path d="M15.5 14.6A4.6 4.6 0 0 1 21 19"/>',
  porta: '<path d="M6 21V4h10v17M3 21h18"/><circle cx="13" cy="12.5" r="1"/><path d="M16 4l3 1.5V21"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.4"/>',
  alvo: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  menos: '<path d="M5 12h14"/>',
  imprimir: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  lixo: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  quake: '<path d="M2 12h4l3-8 4 16 3-8h6"/>',
  fire: '<path d="M12 22c4 0 7-2.7 7-6.8 0-3.6-2.6-6-4.2-8.7-.5 2-1.5 3.2-2.8 3.9C12.3 7 11 4.4 8.5 2c.3 3.6-3.5 6.6-3.5 11.2C5 19.3 8 22 12 22z"/>',
  flood: '<path d="M2 8c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 14c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 20c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/>',
  heat: '<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/><path d="M12 10v7"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
  alert: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  mensagem: '<path d="M4 5h16v11H10l-4.5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  micro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  som: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  pergunta: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><path d="M12 16.8v.2"/>',
  share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M6 11H5v10h14V11h-1"/>',
  'plus-square': '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
  dots: `<circle cx="12" cy="5" r="1.8" ${PONTO}/><circle cx="12" cy="12" r="1.8" ${PONTO}/><circle cx="12" cy="19" r="1.8" ${PONTO}/>`,
  'dots-h': `<circle cx="5" cy="12" r="1.8" ${PONTO}/><circle cx="12" cy="12" r="1.8" ${PONTO}/><circle cx="19" cy="12" r="1.8" ${PONTO}/>`,
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  // Tempo (previsão do IPMA): uma nuvem em baixo, ou mais acima com chuva, trovoada ou nevoeiro por baixo.
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  solnuvem: `<path d="M8 2.5V4M2.5 8H4M4.1 4.1l1.1 1.1M11.9 4.1l-1.1 1.1"/><path d="M5.1 10.6A3.2 3.2 0 0 1 11 7.6"/><path d="${NUVEM_DIREITA}"/>`,
  nuvem: `<path d="${NUVEM}"/>`,
  chuva: `<path d="${NUVEM_CIMA}"/><path d="M8 17.5l-1 3M12 17.5l-1 3M16 17.5l-1 3"/>`,
  trovoada: `<path d="${NUVEM_CIMA}"/><path d="M12.5 15.5 10 19h3l-2.5 3.5"/>`,
  nevoeiro: `<path d="${NUVEM_CIMA}"/><path d="M4 18h16M7 21.5h10"/>`,
  lua: '<path d="M19.5 14.8A8 8 0 1 1 9.2 4.5a6.4 6.4 0 0 0 10.3 10.3z"/>',
  luanuvem: `<path d="M4.4 10.4a4.6 4.6 0 0 1 5.4-6.9 3.6 3.6 0 0 0 2.5 5.4"/><path d="${NUVEM_DIREITA}"/>`,
};

export function icon(nome, classe = 'i') {
  return `<svg class="${classe}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[nome] || ''}</svg>`;
}
