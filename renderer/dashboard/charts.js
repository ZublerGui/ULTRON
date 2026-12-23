'use strict';
// Gráficos em SVG puro, sem bibliotecas. Cores vêm do CSS (classes), em tons de cinza.

const SVGNS = 'http://www.w3.org/2000/svg';

function s(tag, attrs, ...kids) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs || {}) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
  for (const kid of kids.flat()) if (kid != null) n.append(kid);
  return n;
}

/* ---------- dica flutuante ---------- */
const Tip = {
  el: null,
  show(text, ev) {
    this.el ||= document.getElementById('tip');
    this.el.textContent = text;
    this.el.classList.add('on');
    const r = this.el.getBoundingClientRect();
    let x = ev.clientX + 14;
    let y = ev.clientY + 16;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 12;
    this.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  },
  hide() { this.el?.classList.remove('on'); }
};

/* ---------- rosca (linguagens) ---------- */
// items: [{ pct, shade }] → devolve o SVG; onHover(i | -1)
function donut(items, { size = 180, thickness = 24, onHover } = {}) {
  const c = size / 2;
  const r = (size - thickness) / 2 - 4;
  const C = 2 * Math.PI * r;
  const gap = items.length > 1 ? 3 : 0;
  const svg = s('svg', { viewBox: `0 0 ${size} ${size}`, class: 'donut' });
  svg.append(s('circle', { cx: c, cy: c, r, class: 'donut-track', 'stroke-width': thickness + 8 }));

  const g = s('g', { transform: `rotate(-90 ${c} ${c})` });
  let acc = 0;
  items.forEach((it, i) => {
    const full = (it.pct / 100) * C;
    const len = Math.max(0.5, full - gap);
    const seg = s('circle', {
      cx: c, cy: c, r,
      class: `donut-seg shade-${it.shade}`,
      'stroke-width': thickness,
      'stroke-dasharray': `${len} ${C - len}`,
      'stroke-dashoffset': -acc,
      'data-i': i
    });
    seg.addEventListener('mouseenter', () => onHover?.(i));
    seg.addEventListener('mouseleave', () => onHover?.(-1));
    g.append(seg);
    acc += full;
  });
  svg.append(g);
  return svg;
}

/* ---------- anel (CPU, RAM, umidade) ---------- */
function ring({ size = 92, thickness = 7, label = '', unit = '%' } = {}) {
  const c = size / 2;
  const r = c - thickness / 2 - 1;
  const C = 2 * Math.PI * r;
  const bar = s('circle', {
    cx: c, cy: c, r, class: 'ring-bar', 'stroke-width': thickness,
    'stroke-dasharray': `0 ${C}`, transform: `rotate(-90 ${c} ${c})`
  });
  const svg = s('svg', { viewBox: `0 0 ${size} ${size}` },
    s('circle', { cx: c, cy: c, r, class: 'ring-track', 'stroke-width': thickness }),
    bar);

  const wrap = document.createElement('div');
  wrap.className = 'ring';
  const val = document.createElement('div');
  val.className = 'ring-val';
  const num = document.createElement('strong');
  const u = document.createElement('small');
  u.textContent = unit;
  const lab = document.createElement('span');
  lab.textContent = label;
  val.append(num, u);
  wrap.append(svg, val, lab);

  return {
    el: wrap,
    set(v) {
      const p = Math.max(0, Math.min(100, Number(v) || 0));
      bar.setAttribute('stroke-dasharray', `${(p / 100) * C} ${C}`);
      num.textContent = Math.round(p);
      wrap.classList.toggle('hot', p >= 85);
    }
  };
}

/* ---------- linha / área ---------- */
function linePath(values, w, h, min, max, pad = 2) {
  const span = max - min || 1;
  const step = values.length > 1 ? w / (values.length - 1) : 0;
  return values.map((v, i) => {
    const x = i * step;
    const y = pad + (h - pad * 2) * (1 - (v - min) / span);
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join('');
}

function sparkline(values, { width = 240, height = 46, min = 0, max = 100 } = {}) {
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', class: 'spark' });
  if (values.length < 2) return svg;
  const d = linePath(values, width, height, min, max);
  svg.append(
    s('path', { d: `${d}L${width} ${height}L0 ${height}Z`, class: 'spark-area' }),
    s('path', { d, class: 'spark-line', 'vector-effect': 'non-scaling-stroke' })
  );
  return svg;
}

// Próximas 24 h: temperatura (área) e umidade (tracejada, escala 0–100%).
function hourlyChart(hours) {
  const W = 420, H = 92, TOP = 16, BOTTOM = 16;
  const plotH = H - TOP - BOTTOM;
  const temps = hours.map((x) => x.temp);
  const min = Math.min(...temps) - 1;
  const max = Math.max(...temps) + 1;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'hourly', preserveAspectRatio: 'none' });
  const g = s('g', { transform: `translate(0 ${TOP})` });
  const tPath = linePath(temps, W, plotH, min, max, 4);
  const hPath = linePath(hours.map((x) => x.humidity), W, plotH, 0, 100, 4);
  g.append(
    s('path', { d: `${tPath}L${W} ${plotH}L0 ${plotH}Z`, class: 'hourly-area' }),
    s('path', { d: hPath, class: 'hourly-hum', 'vector-effect': 'non-scaling-stroke' }),
    s('path', { d: tPath, class: 'hourly-line', 'vector-effect': 'non-scaling-stroke' })
  );
  svg.append(g);

  // marcas a cada 3 h: hora embaixo, temperatura em cima
  const step = W / (hours.length - 1);
  const labels = document.createElement('div');
  labels.className = 'hourly-labels';
  hours.forEach((x, i) => {
    if (i % 3) return;
    const pos = (i * step / W) * 100;
    const t = document.createElement('span');
    t.className = 'hl-temp';
    t.textContent = `${Math.round(x.temp)}°`;
    t.style.left = `${pos}%`;
    const hr = document.createElement('span');
    hr.className = 'hl-hour';
    hr.textContent = i === 0 ? 'agora' : `${x.time.slice(11, 13)}h`;
    hr.style.left = `${pos}%`;
    labels.append(t, hr);
  });

  const wrap = document.createElement('div');
  wrap.className = 'hourly-wrap tip-zone';
  wrap.append(svg, labels);

  // dica: hora mais próxima do cursor
  wrap.addEventListener('mousemove', (ev) => {
    const r = wrap.getBoundingClientRect();
    const i = Math.max(0, Math.min(hours.length - 1, Math.round(((ev.clientX - r.left) / r.width) * (hours.length - 1))));
    const x = hours[i];
    Tip.show(`${x.time.slice(11, 16)}  ·  ${x.temp.toFixed(1)}°C\nUmidade ${x.humidity}%` +
      (x.pop != null ? `  ·  Chuva ${x.pop}%` : ''), ev);
  });
  wrap.addEventListener('mouseleave', () => Tip.hide());
  return wrap;
}

/* ---------- mapa de calor (horas por dia) ---------- */
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const HEAT_LEVELS = [0, 1, 2.5, 4.5, 7];   // limites em horas: 0 | ≤1 | ≤2,5 | ≤4,5 | ≤7 | >7

function heatLevel(h) {
  if (!h) return 0;
  let l = 1;
  while (l < HEAT_LEVELS.length && h > HEAT_LEVELS[l]) l++;
  return l;
}

function heatmap({ start, days }, { describe } = {}) {
  const CELL = 12, GAP = 3, STEP = CELL + GAP, LEFT = 30, TOP = 18;
  const [y, m, d] = start.split('-').map(Number);
  const first = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const total = Math.round((today - first) / 864e5) + 1;
  const weeks = Math.ceil(total / 7);
  const W = LEFT + weeks * STEP - GAP;
  const H = TOP + 7 * STEP - GAP;

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'heatmap tip-zone' });
  [['seg', 1], ['qua', 3], ['sex', 5]].forEach(([t, row]) =>
    svg.append(s('text', { x: 0, y: TOP + row * STEP + CELL - 2, class: 'hm-label' }, t)));

  for (let i = 0; i < total; i++) {
    const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    const week = Math.floor(i / 7);
    const row = date.getDay();
    if (row === 0 && date.getDate() <= 7 && week < weeks - 1) {
      svg.append(s('text', { x: LEFT + week * STEP, y: 11, class: 'hm-label' }, MONTHS[date.getMonth()]));
    }
    const key = dayKey(date);
    const v = days[key];
    svg.append(s('rect', {
      x: LEFT + week * STEP, y: TOP + row * STEP, width: CELL, height: CELL, rx: 2.5,
      class: `hm l${heatLevel(v?.h)}${i === total - 1 ? ' today' : ''}`,
      'data-k': key
    }));
  }

  svg.addEventListener('mousemove', (ev) => {
    const k = ev.target.dataset?.k;
    if (k) Tip.show(describe ? describe(k, days[k]) : k, ev);
    else Tip.hide();
  });
  svg.addEventListener('mouseleave', () => Tip.hide());
  return svg;
}

function heatLegend() {
  const wrap = document.createElement('div');
  wrap.className = 'legend-scale';
  const labels = ['0 h', 'até 1 h', '1–2,5 h', '2,5–4,5 h', '4,5–7 h', 'mais de 7 h'];
  const less = document.createElement('span');
  less.textContent = 'Menos';
  wrap.append(less);
  labels.forEach((t, l) => {
    const sq = document.createElement('i');
    sq.className = `hm-key l${l}`;
    sq.title = t;
    wrap.append(sq);
  });
  const more = document.createElement('span');
  more.textContent = 'Mais';
  wrap.append(more);
  return wrap;
}

function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
