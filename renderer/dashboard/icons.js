'use strict';
// Ícones em traço fino (24×24, currentColor). São constantes do app: seguros para innerHTML.
const CLOUD = 'M7.5 18.5h9.6a3.9 3.9 0 0 0 .5-7.77A5.4 5.4 0 0 0 7.1 9.2a4.65 4.65 0 0 0 .4 9.3z';
const CLOUD_HI = 'M7.5 15h9.6a3.9 3.9 0 0 0 .5-7.77A5.4 5.4 0 0 0 7.1 5.7a4.65 4.65 0 0 0 .4 9.3z';

const ICONS = {
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  moon: '<path d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z"/>',
  partly: '<path d="M8.6 2.6v1.6M3.2 8.1H1.6M4.6 4.1l1.1 1.1M12.6 4.1l-1.1 1.1"/><path d="M5.2 11.2a3.6 3.6 0 0 1 6.6-3.4"/><path d="M9.3 20.5h8.2a3.5 3.5 0 0 0 .4-6.97 4.8 4.8 0 0 0-9.2-1.2 4.1 4.1 0 0 0 .6 8.17z"/>',
  partlyNight: '<path d="M11.4 7.6A4.6 4.6 0 0 1 5.6 2.4a4.6 4.6 0 1 0 5.8 5.2z"/><path d="M9.3 20.5h8.2a3.5 3.5 0 0 0 .4-6.97 4.8 4.8 0 0 0-9.2-1.2 4.1 4.1 0 0 0 .6 8.17z"/>',
  cloud: `<path d="${CLOUD}"/>`,
  fog: '<path d="M7.5 12h9.6a3.9 3.9 0 0 0 .5-7.4M4 15.5h16M5.5 19h13"/><path d="M5.2 11a4.6 4.6 0 0 1 2-5.6 5.4 5.4 0 0 1 9.6.2"/>',
  drizzle: `<path d="${CLOUD_HI}"/><path d="M8.5 18.5v.01M12 20v.01M15.5 18.5v.01M10 21.8v.01M14 21.8v.01"/>`,
  rain: `<path d="${CLOUD_HI}"/><path d="M8.6 17.6l-1.2 3M12.4 17.6l-1.2 3M16.2 17.6l-1.2 3"/>`,
  storm: `<path d="${CLOUD_HI}"/><path d="M12.8 16.2l-2.4 3.6h3.2l-2.4 3.6"/>`,
  snow: `<path d="${CLOUD_HI}"/><path d="M8.5 18v3M7 19.5h3M15.5 18v3M14 19.5h3M12 20.5v.01"/>`,

  // interface
  refresh: '<path d="M20 11.5A8 8 0 0 0 6.2 6.3L4 8.5M4 4v4.5h4.5M4 12.5a8 8 0 0 0 13.8 5.2l2.2-2.2M20 20v-4.5h-4.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  prev: '<path d="M14.5 6l-6 6 6 6"/>',
  next: '<path d="M9.5 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M5 7h14M10 11v6M14 11v6M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12M9.5 7V4.8A.8.8 0 0 1 10.3 4h3.4a.8.8 0 0 1 .8.8V7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h7"/>',
  gauge: '<path d="M4.5 18a8.5 8.5 0 1 1 15 0"/><path d="M12 13.5l4-4"/><circle cx="12" cy="14" r="1.2"/>',
  uv: '<circle cx="12" cy="12" r="3.4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  umbrella: '<path d="M3 12a9 9 0 0 1 18 0zM12 12v6.5a2 2 0 0 1-4 0M12 3v-.5"/>',
  sunrise: '<path d="M4 18h16M7 14.5a5 5 0 0 1 10 0M12 4v4M9.5 6.5L12 4l2.5 2.5M4.6 11l1.4 1M19.4 11L18 12"/>',
  sunset: '<path d="M4 18h16M7 14.5a5 5 0 0 1 10 0M12 4v4M9.5 5.5L12 8l2.5-2.5M4.6 11l1.4 1M19.4 11L18 12"/>',
  drop: '<path d="M12 3.5s6 6.5 6 10.5a6 6 0 0 1-12 0c0-4 6-10.5 6-10.5z"/>',
  github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'
};

function icon(name, cls = '') {
  const span = document.createElement('span');
  span.className = `ico ${cls}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name] || ''}</svg>`;
  return span;
}

// Códigos de tempo da OMM (os mesmos que a Open-Meteo devolve).
function weatherInfo(code, isDay = true) {
  const c = Number(code);
  if (c === 0) return { label: isDay ? 'Céu limpo' : 'Noite limpa', icon: isDay ? 'sun' : 'moon' };
  if (c === 1) return { label: 'Predominantemente limpo', icon: isDay ? 'sun' : 'moon' };
  if (c === 2) return { label: 'Parcialmente nublado', icon: isDay ? 'partly' : 'partlyNight' };
  if (c === 3) return { label: 'Nublado', icon: 'cloud' };
  if (c === 45 || c === 48) return { label: 'Neblina', icon: 'fog' };
  if (c >= 51 && c <= 55) return { label: 'Garoa', icon: 'drizzle' };
  if (c === 56 || c === 57) return { label: 'Garoa congelante', icon: 'drizzle' };
  if (c === 61) return { label: 'Chuva fraca', icon: 'rain' };
  if (c === 63) return { label: 'Chuva moderada', icon: 'rain' };
  if (c === 65) return { label: 'Chuva forte', icon: 'rain' };
  if (c === 66 || c === 67) return { label: 'Chuva congelante', icon: 'rain' };
  if (c >= 71 && c <= 77) return { label: 'Neve', icon: 'snow' };
  if (c >= 80 && c <= 82) return { label: c === 82 ? 'Pancadas fortes' : 'Pancadas de chuva', icon: 'rain' };
  if (c === 85 || c === 86) return { label: 'Pancadas de neve', icon: 'snow' };
  if (c === 95) return { label: 'Trovoada', icon: 'storm' };
  if (c === 96 || c === 99) return { label: 'Trovoada com granizo', icon: 'storm' };
  return { label: '—', icon: 'cloud' };
}
