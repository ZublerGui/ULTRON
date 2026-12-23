'use strict';
/* global ICONS, icon, weatherInfo, Tip, donut, ring, sparkline, hourlyChart, heatmap, heatLegend, dayKey */

const $ = (id) => document.getElementById(id);
const api = window.dash;

// Cria elementos: h('div.a.b', { text, onclick, ...atributos }, ...filhos)
function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.');
  const n = document.createElement(tag || 'div');
  if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid);
  return n;
}

const nf = new Intl.NumberFormat('pt-BR');
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const fmtTime = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fmtToday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtMonth = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const fmtDay = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtTipDay = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric' });
const fmtShortDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WD_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const state = { settings: {}, events: {}, tasks: [], userName: '', gh: null, weather: null, cpuHist: [] };

async function call(fn, ...args) {
  const r = await fn(...args);
  if (!r || !r.ok) throw new Error(r?.error || 'Falha inesperada');
  return r.data;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const noDots = (s) => s.replace(/\./g, '');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const pct = (p) => (p < 0.1 ? '<0,1%' : `${nf1.format(p)}%`);
const gb = (b) => `${nf1.format(b / 1024 ** 3)} GB`;

function ago(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  const hr = Math.round(m / 60);
  return hr < 24 ? `há ${hr} h` : `há ${Math.round(hr / 24)} d`;
}

function uptimeText(sec) {
  const d = Math.floor(sec / 86400);
  const hr = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return d ? `${d} d ${hr} h` : hr ? `${hr} h ${m} min` : `${m} min`;
}

function emptyState(text, action) {
  return h('div.empty', null,
    h('p', { text }),
    action && h('button.chip', { type: 'button', onclick: action.fn, text: action.label }));
}

function skeleton(lines = 4, text = '') {
  return h('div.skel', null, text && h('p', { text }), Array.from({ length: lines }, () => h('i')));
}

/* =============== cabeçalho =============== */
let lastDay = '';
function tick() {
  const now = new Date();
  $('clock').textContent = fmtTime.format(now);
  $('sec').textContent = String(now.getSeconds()).padStart(2, '0');
  $('today').textContent = cap(fmtToday.format(now));
  const hr = now.getHours();
  const g = hr >= 5 && hr < 12 ? 'Bom dia' : hr >= 12 && hr < 18 ? 'Boa tarde' : 'Boa noite';
  $('greet').textContent = state.userName ? `${g}, ${state.userName}` : g;
  // virou o dia com o painel aberto
  const key = dayKey(now);
  if (lastDay && key !== lastDay) renderCalendar();
  lastDay = key;
  setTimeout(tick, 1000 - now.getMilliseconds() + 5);
}

/* =============== clima =============== */
const cityLabel = (c) => `${c.name}${c.admin && c.admin !== c.name ? `, ${c.admin}` : ''}`;
const cityFull = (c) => [c.name, c.admin !== c.name && c.admin, c.country].filter(Boolean).join(', ');

function compass(deg) {
  return ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((deg % 360) / 45)) % 8];
}
function uvLabel(uv) {
  return uv < 3 ? 'baixo' : uv < 6 ? 'moderado' : uv < 8 ? 'alto' : uv < 11 ? 'muito alto' : 'extremo';
}
function humidityInfo(hm) {
  if (hm < 30) return ['Ar muito seco', 'Beba água e hidrate-se'];
  if (hm < 40) return ['Ar seco', 'Um pouco abaixo do ideal'];
  if (hm <= 60) return ['Confortável', 'Faixa ideal: 40 a 60%'];
  if (hm <= 75) return ['Úmido', 'Ar mais abafado'];
  return ['Muito úmido', 'Sensação de calor maior'];
}

let weatherRetry = null;
async function loadWeather(force) {
  const body = $('weather-body');
  const city = state.settings.city;
  $('weather-city').textContent = city ? cityLabel(city) : '';
  if (!city) {
    state.weather = null;
    body.replaceChildren(emptyState('Escolha sua cidade para ver temperatura, umidade e previsão.',
      { label: 'Escolher cidade', fn: openSettings }));
    return;
  }
  if (!state.weather) body.replaceChildren(skeleton(6));
  try {
    state.weather = await call(api.weather, force);
    if (state.weather) renderWeather(state.weather);
  } catch (e) {
    if (state.weather) {
      $('weather-city').textContent = `${cityLabel(city)} · sem conexão`;
    } else {
      body.replaceChildren(emptyState(`Não consegui carregar o clima. ${e.message} Tento de novo em 1 minuto.`,
        { label: 'Tentar agora', fn: () => loadWeather(true) }));
      clearTimeout(weatherRetry);
      weatherRetry = setTimeout(() => loadWeather(true), 60e3);
    }
  }
}

function renderWeather(w) {
  const c = w.current;
  const today = w.daily[0];
  const info = weatherInfo(c.code, c.isDay);
  $('weather-city').textContent = cityLabel(w.city);

  const now = h('div.w-now', null,
    icon(info.icon, 'w-icon'),
    h('div.w-temp', null, h('strong', { text: Math.round(c.temp) }), h('span', { text: '°C' })),
    h('div.w-desc', null,
      h('b', { text: info.label }),
      h('span', { text: `Sensação de ${Math.round(c.feels)}°` }),
      h('span', { text: `Máx ${Math.round(today.max)}°  ·  Mín ${Math.round(today.min)}°` })));

  const hum = ring({ size: 84, thickness: 7, label: 'Umidade' });
  hum.set(c.humidity);
  const [humTitle, humHint] = humidityInfo(c.humidity);

  const detail = (ic, label, value) => h('div.w-detail', null, h('span', null, icon(ic, 'tiny'), label), h('b', { text: value }));
  const details = h('div.w-details', null,
    detail('wind', 'Vento', `${Math.round(c.wind)} km/h ${compass(c.windDir)}`),
    detail('gauge', 'Pressão', `${Math.round(c.pressure)} hPa`),
    detail('uv', 'Índice UV', today.uv != null ? `${nf1.format(today.uv)} · ${uvLabel(today.uv)}` : '—'),
    detail('umbrella', 'Chuva hoje', today.pop != null ? `${today.pop}%` : '—'),
    detail('sunrise', 'Nascer', today.sunrise.slice(11, 16)),
    detail('sunset', 'Pôr do sol', today.sunset.slice(11, 16)));

  const mid = h('div.w-mid', null,
    h('div.w-hum', null, hum.el, h('div.w-hum-txt', null, h('b', { text: humTitle }), h('span', { text: humHint }))),
    details);

  const hourly = h('div.w-section', null,
    h('div.w-sec-head', null,
      h('h3', { text: 'Próximas 24 horas' }),
      h('span.key', null, h('i.k-temp'), 'temperatura', h('i.k-hum'), 'umidade')),
    hourlyChart(w.hourly));

  const lo = Math.min(...w.daily.map((d) => d.min));
  const hi = Math.max(...w.daily.map((d) => d.max));
  const span = hi - lo || 1;
  const days = h('div.w-days', null, w.daily.map((d, i) => {
    const inf = weatherInfo(d.code, true);
    const fillBar = h('i.range-fill');
    fillBar.style.left = `${((d.min - lo) / span) * 100}%`;
    fillBar.style.right = `${((hi - d.max) / span) * 100}%`;
    return h('div.w-day', { 'data-tip': `${inf.label}${d.pop != null ? ` · chuva ${d.pop}%` : ''}` },
      h('span.w-dname', { text: i === 0 ? 'Hoje' : WD_SHORT[parseKey(d.date).getDay()] }),
      icon(inf.icon),
      h('span.w-pop', { text: d.pop >= 20 ? `${d.pop}%` : '' }),
      h('span.w-min', { text: `${Math.round(d.min)}°` }),
      h('span.range', null, fillBar),
      h('span.w-max', { text: `${Math.round(d.max)}°` }));
  }));

  $('weather-body').replaceChildren(now, mid, hourly,
    h('div.w-section', null, h('div.w-sec-head', null, h('h3', { text: 'Próximos 7 dias' })), days));
}

/* =============== GitHub =============== */
const GH_IDS = ['profile-body', 'lang-body', 'heat-body', 'rhythm-body', 'repos-body'];

async function loadGithub(force) {
  const s = state.settings;
  if (!s.githubUser && !s.hasToken) {
    state.gh = null;
    renderGithubEmpty();
    return;
  }
  if (!state.gh) {
    $('profile-body').replaceChildren(skeleton(5, 'Lendo seus repositórios no GitHub…'));
    for (const id of GH_IDS.slice(1)) $(id).replaceChildren(skeleton(4));
  } else {
    $('profile-sub').textContent = 'atualizando…';
  }
  try {
    const data = await call(api.github, force);
    if (!data) { renderGithubEmpty(); return; }
    state.gh = data;
    renderGithub(data);
    renderCalendar();   // o calendário marca os dias com commits
  } catch (e) {
    if (state.gh) {
      $('profile-sub').textContent = 'falha ao atualizar';
      $('profile-body').querySelector('.foot')?.replaceChildren(e.message);
    } else {
      $('profile-body').replaceChildren(emptyState(e.message, { label: 'Tentar de novo', fn: () => loadGithub(true) }));
      for (const id of GH_IDS.slice(1)) $(id).replaceChildren(emptyState('Sem dados do GitHub.'));
    }
  }
}

function renderGithubEmpty() {
  $('profile-sub').textContent = '';
  $('heat-legend').replaceChildren();
  $('profile-body').replaceChildren(emptyState('Conecte seu GitHub para ver linguagens, dias de trabalho e seu ritmo.',
    { label: 'Configurar GitHub', fn: openSettings }));
  for (const id of GH_IDS.slice(1)) $(id).replaceChildren(emptyState('Aguardando o GitHub.'));
}

function renderGithub(g) {
  renderProfile(g);
  renderLanguages(g);
  renderHeat(g);
  renderRhythm(g);
  renderRepos(g);
}

function renderProfile(g) {
  const t = g.totals;
  const tile = (value, label) => h('div.tile', null, h('strong', { text: value }), h('span', { text: label }));
  const sub = $('profile-sub');
  sub.textContent = `12 meses · atualizado ${ago(g.fetchedAt)}` + (g.stale ? ' · sem conexão' : g.partial ? ' · parcial' : '');
  const why = g.stale ? `Mostrando o último resultado. ${g.error || ''}`
    : g.partial ? (g.withToken ? 'Alguns repositórios não responderam.' : 'Sem token o painel lê até 20 repositórios públicos.') : '';
  if (why) sub.dataset.tip = why; else delete sub.dataset.tip;
  const noRepos = !g.repoCount && !g.withToken;

  $('profile-body').replaceChildren(
    h('div.gh-who', null,
      h('img.avatar', { src: g.avatar, alt: '' }),
      h('div.gh-names', null,
        h('b', { text: g.name }),
        h('a', { href: g.url, target: '_blank', text: `@${g.login}` })),
      h('span.badge', { text: g.withToken ? `${g.privateRepos} privados incluídos` : 'só públicos' })),
    h('div.tiles', null,
      tile(nf.format(t.commits), 'commits'),
      tile(`${nf.format(t.hours)} h`, 'horas'),
      tile(nf.format(t.activeDays), 'dias ativos'),
      tile(t.activeDays ? `${nf1.format(t.hours / t.activeDays)} h` : '—', 'por dia'),
      tile(`${t.currentStreak} d`, 'sequência'),
      tile(`${t.longestStreak} d`, 'recorde'),
      tile(nf.format(g.repoCount), 'repositórios'),
      tile(nf.format(g.stars), 'estrelas')),
    ...(noRepos ? [h('p.foot', { text: 'Nenhum repositório público. Adicione um token nas configurações para incluir os privados.' })] : []));
}

function renderLanguages(g) {
  if (!g.languages.length) {
    $('lang-body').replaceChildren(emptyState(g.withToken || g.repoCount
      ? 'Nenhum código encontrado nos repositórios.'
      : 'Sem repositórios públicos. Com um token, os privados entram aqui.',
    !g.withToken && { label: 'Adicionar token', fn: openSettings }));
    return;
  }
  // tons de cinza do mais claro (mais usada) ao mais escuro; "Outros" sempre o último tom
  const items = g.languages.map((l, i) => ({ ...l, shade: l.other ? 6 : Math.min(i, 5) }));
  const num = h('strong');
  const name = h('span');
  const center = h('div.donut-center', null, num, name);
  let svg;
  const legend = h('ul.lang-legend', null, items.map((it, i) =>
    h('li', { onmouseenter: () => focus(i), onmouseleave: () => focus(-1) },
      h(`i.sw.shade-${it.shade}`),
      h('span', { text: it.name }),
      h('b', { text: pct(it.pct) }))));

  function focus(i) {
    const it = items[i >= 0 ? i : 0];
    num.textContent = pct(it.pct);
    name.textContent = it.name;
    svg.classList.toggle('hovering', i >= 0);
    svg.querySelectorAll('.donut-seg').forEach((seg, k) => seg.classList.toggle('on', k === i));
    [...legend.children].forEach((li, k) => li.classList.toggle('on', k === i));
  }

  svg = donut(items, { onHover: focus });
  $('lang-body').replaceChildren(h('div.lang', null, h('div.donut-wrap', null, svg, center), legend));
  focus(-1);
}

function renderHeat(g) {
  const t = g.totals;
  const best = t.bestDay;
  $('heat-sub').textContent = `${nf.format(t.hours)} h estimadas em ${nf.format(t.commits)} commits` +
    (best ? ` · recorde de ${nf1.format(best.h)} h em ${noDots(fmtShortDate.format(parseKey(best.date)))}` : '');
  $('heat-legend').replaceChildren(heatLegend());

  const svg = heatmap(g, {
    describe: (k, v) => {
      const date = cap(noDots(fmtTipDay.format(parseKey(k))));
      return v ? `${date}\n${nf1.format(v.h)} h estimadas · ${v.c} commit${v.c > 1 ? 's' : ''}` : `${date}\nSem commits`;
    }
  });

  $('heat-body').replaceChildren(h('div.heat-wrap', null, svg));
}

function renderRhythm(g) {
  const hours = g.hourOfDay;
  const max = Math.max(...hours);
  if (!max) {
    $('rhythm-sub').textContent = 'commits por horário';
    $('rhythm-body').replaceChildren(emptyState('Sem commits nos últimos 12 meses.'));
    return;
  }
  const peak = hours.indexOf(max);
  const wdh = g.weekdayHours;
  const bestWd = wdh.indexOf(Math.max(...wdh));
  $('rhythm-sub').textContent = `pico às ${peak}h · mais forte: ${WEEKDAYS[bestWd]} · ${nf1.format(g.totals.hours / 52)} h por semana`;

  const bars = h('div.hbars', null, hours.map((n, i) => {
    const b = h(`i${i === peak ? '.peak' : ''}`);
    b.style.height = `${Math.max(3, (n / max) * 100)}%`;
    return h('div.hbar', { 'data-tip': `${i}h às ${i + 1}h · ${nf.format(n)} commit${n === 1 ? '' : 's'}` }, b);
  }));
  const axis = h('div.haxis', null, ['0h', '6h', '12h', '18h', '23h'].map((t) => h('span', { text: t })));

  const wd = g.weekdayHours;
  const wmax = Math.max(1, ...wd);
  const order = [1, 2, 3, 4, 5, 6, 0];
  const weekBars = h('div.wbars', null, order.map((d) => {
    const f = h('i');
    f.style.width = `${(wd[d] / wmax) * 100}%`;
    return h('div.wbar', null, h('span', { text: WD_SHORT[d] }), h('span.track', null, f), h('b', { text: `${nf.format(Math.round(wd[d]))} h` }));
  }));

  $('rhythm-body').replaceChildren(h('div.rhythm', null,
    h('div.rhythm-hours', null, h('h3.mini', { text: 'Commits por hora' }), bars, axis),
    h('div.rhythm-week', null, h('h3.mini', { text: 'Horas por dia' }), weekBars)));
}

function renderRepos(g) {
  if (!g.topRepos.length) {
    $('repos-body').replaceChildren(emptyState('Sem commits nos últimos 12 meses.'));
    return;
  }
  const max = g.topRepos[0].commits;
  $('repos-body').replaceChildren(h('ul.repo-list', null, g.topRepos.map((r) => {
    const f = h('i');
    f.style.width = `${(r.commits / max) * 100}%`;
    return h('li', null,
      h('div.repo-top', null,
        r.url ? h('a', { href: r.url, target: '_blank', text: r.name }) : h('span', { text: r.name }),
        r.private && icon('lock', 'tiny'),
        h('span.repo-lang', { text: r.language }),
        h('b', { text: `${nf.format(r.commits)} commits` })),
      h('span.track', null, f));
  })));
}

/* =============== sistema =============== */
let sys = null;

// Pastilhas de vidro no cabeçalho: CPU (com histórico), RAM, disco e tempo ligado.
function buildSystem() {
  const pill = (label) => {
    const value = h('b');
    const sub = h('span.ps-sub');
    const meter = h('i');
    const el = h('div.pill', null, h('span.ps-label', { text: label }), value, sub, h('span.track', null, meter));
    return { el, value, sub, meter };
  };
  const cpu = pill('CPU');
  const spark = h('div.pill-spark');
  cpu.el.append(spark);
  const ram = pill('RAM');
  const disk = pill('Disco');
  const up = pill('Ligado há');
  up.el.classList.add('no-meter');
  $('top-sys').replaceChildren(cpu.el, ram.el, disk.el, up.el);
  sys = { cpu, spark, ram, disk, up };
}

async function pollSystem() {
  try {
    const d = await call(api.system);
    if (!sys) buildSystem();
    const set = (p, value, sub, frac, tip) => {
      p.value.textContent = value;
      p.sub.textContent = sub;
      p.meter.style.transform = `scaleX(${Math.max(0, Math.min(1, frac))})`;
      p.el.dataset.tip = tip;
    };
    state.cpuHist.push(d.cpu);
    if (state.cpuHist.length > 60) state.cpuHist.shift();
    set(sys.cpu, `${d.cpu}%`, '', d.cpu / 100, `${d.cpuModel}\n${d.cores} núcleos · linha: últimos 2 minutos`);
    sys.spark.replaceChildren(sparkline(state.cpuHist, { width: 120, height: 26 }));
    set(sys.ram, `${d.ram}%`, `${gb(d.memUsed)} / ${gb(d.memTotal)}`, d.ram / 100, `Memória em uso: ${gb(d.memUsed)} de ${gb(d.memTotal)}`);
    if (d.disk) {
      const used = 1 - d.disk.free / d.disk.total;
      set(sys.disk, gb(d.disk.free), `livres em ${d.disk.drive}`, used, `Disco ${d.disk.drive}: ${gb(d.disk.free)} livres de ${gb(d.disk.total)}`);
    }
    set(sys.up, uptimeText(d.uptime), 'desde o boot', 0, 'Tempo desde que o Windows foi ligado');
  } catch { /* tenta de novo no próximo ciclo */ }
}

/* =============== calendário =============== */
const cal = { view: null, sel: '' };

function resetCalendar() {
  const t = new Date();
  cal.view = new Date(t.getFullYear(), t.getMonth(), 1);
  cal.sel = dayKey(t);
}

function renderCalendar() {
  const v = cal.view;
  const todayKey = dayKey(new Date());
  $('cal-title').textContent = cap(fmtMonth.format(v));

  const cells = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((t) => h('span.cal-wd', { text: t }));
  const first = new Date(v.getFullYear(), v.getMonth(), 1 - v.getDay());
  for (let i = 0; i < 42; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    const key = dayKey(d);
    const evs = state.events[key]?.length || 0;
    const worked = state.gh?.days?.[key];
    const cls = ['cal-d'];
    if (d.getMonth() !== v.getMonth()) cls.push('out');
    if (key === todayKey) cls.push('today');
    if (key === cal.sel) cls.push('sel');
    const tip = [evs && `${evs} marcaç${evs > 1 ? 'ões' : 'ão'}`, worked && `${nf1.format(worked.h)} h no GitHub`].filter(Boolean).join(' · ');
    cells.push(h(`button.${cls.join('.')}`, {
      type: 'button',
      'data-tip': tip || null,
      onclick: () => {
        cal.sel = key;
        if (d.getMonth() !== v.getMonth()) cal.view = new Date(d.getFullYear(), d.getMonth(), 1);
        renderCalendar();
      }
    },
    h('span', { text: d.getDate() }),
    h('span.marks', null, evs ? h('i.ev') : null, worked ? h('i.gh') : null)));
  }
  $('cal-grid').replaceChildren(...cells);
  renderDay();
  renderUpcoming();
}

const byTime = (a, b) => (a.time || '99').localeCompare(b.time || '99');

function renderDay() {
  $('cal-day-title').textContent = cap(fmtDay.format(parseKey(cal.sel)));
  const list = (state.events[cal.sel] || []).slice().sort(byTime);
  $('cal-events').replaceChildren(...(list.length ? list.map((e) =>
    h('li.item', null,
      h('span.time', { text: e.time || 'dia todo' }),
      h('span.text', { text: e.text }),
      h('button.icon-btn.xs.del', { type: 'button', title: 'Remover', onclick: () => removeEvent(cal.sel, e.id) }, icon('trash')))
  ) : [h('li.muted', { text: 'Nada marcado neste dia.' })]));
}

function renderUpcoming() {
  const out = [];
  const t = new Date();
  for (let i = 0; i < 14; i++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i);
    const key = dayKey(d);
    for (const e of (state.events[key] || []).slice().sort(byTime)) {
      const label = i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : cap(noDots(fmtShort.format(d)));
      out.push(h('li.item', {
        onclick: () => { cal.sel = key; cal.view = new Date(d.getFullYear(), d.getMonth(), 1); renderCalendar(); }
      },
      h('span.when', { text: label }),
      h('span.time', { text: e.time || '' }),
      h('span.text', { text: e.text })));
    }
  }
  $('cal-upcoming').replaceChildren(...(out.length ? out.slice(0, 8) : [h('li.muted', { text: 'Nenhuma marcação nos próximos dias.' })]));
}

async function persistEvents() {
  try { state.events = await call(api.saveEvents, state.events); } catch { /* fica na memória até a próxima gravação */ }
}

function removeEvent(key, id) {
  state.events[key] = (state.events[key] || []).filter((e) => e.id !== id);
  if (!state.events[key].length) delete state.events[key];
  renderCalendar();
  persistEvents();
}

/* =============== tarefas =============== */
// Grava em fila: cada gravação leva o estado mais recente, e a resposta do
// processo principal nunca sobrescreve uma mudança feita enquanto ela viajava.
let taskSaving = Promise.resolve();
function persistTasks() {
  taskSaving = taskSaving.then(async () => {
    try { await call(api.saveTasks, state.tasks); } catch { /* fica na memória até a próxima gravação */ }
  });
  return taskSaving;
}

// Tarefas antigas podem ter chegado sem id; sem id não dá para marcar nem excluir.
function ensureTaskIds() {
  const seen = new Set();
  for (const t of state.tasks) {
    if (!t.id || seen.has(t.id)) t.id = uid();
    seen.add(t.id);
  }
}

// Toda ação procura a tarefa pelo id no estado atual, nunca por referência guardada.
function toggleTask(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  t.done = !t.done;
  renderTasks();
  persistTasks();
}

function removeTask(id) {
  state.tasks = state.tasks.filter((x) => x.id !== id);
  renderTasks();
  persistTasks();
}

function renderTasks() {
  const done = state.tasks.filter((t) => t.done).length;
  const total = state.tasks.length;
  $('tasks-sub').textContent = total ? `${done} de ${total} concluídas` : '';
  $('tasks-clear').hidden = !done;
  const bar = $('tasks-progress');
  if (bar) bar.style.transform = `scaleX(${total ? done / total : 0})`;

  const sorted = [...state.tasks.filter((t) => !t.done), ...state.tasks.filter((t) => t.done)];
  $('task-list').replaceChildren(...(sorted.length ? sorted.map((t) =>
    h(`li.item.task${t.done ? '.done' : ''}`, { 'data-id': t.id },
      h('button.check', {
        type: 'button',
        'aria-pressed': String(t.done),
        'aria-label': t.done ? `Desmarcar "${t.text}"` : `Concluir "${t.text}"`,
        title: t.done ? 'Desmarcar' : 'Concluir',
        onclick: () => toggleTask(t.id)
      }, icon('check')),
      h('span.text', { text: t.text, title: t.text, ondblclick: () => toggleTask(t.id) }),
      h('button.icon-btn.xs.del', {
        type: 'button',
        'aria-label': `Excluir "${t.text}"`,
        title: 'Excluir tarefa',
        onclick: () => removeTask(t.id)
      }, icon('trash')))
  ) : [h('li.muted', { text: 'Nenhuma tarefa. Aproveite.' })]));
}

/* =============== configurações =============== */
let pendingCity;      // undefined = sem mudança
let citySeq = 0;
let cityTimer = null;
let cityResults = [];

function openSettings() {
  const s = state.settings;
  pendingCity = undefined;
  cityResults = [];
  $('city-q').value = '';
  $('city-results').replaceChildren();
  $('city-current').textContent = s.city ? `Atual: ${cityFull(s.city)}` : 'Nenhuma cidade escolhida.';
  $('gh-user').value = s.githubUser || '';
  $('gh-token').value = '';
  $('gh-token').placeholder = s.hasToken ? '•••••••• salvo (digite para trocar)' : 'ghp_… ou github_pat_…';
  $('gh-token-clear').checked = false;
  $('gh-token-clear-row').hidden = !s.hasToken;
  $('settings-error').textContent = '';
  if (!$('settings').open) $('settings').showModal();
  $('city-q').focus();
}

function pickCity(c) {
  pendingCity = c;
  cityResults = [];
  $('city-q').value = '';
  $('city-results').replaceChildren();
  $('city-current').textContent = `Selecionada: ${cityFull(c)}`;
}

function searchCity() {
  const q = $('city-q').value.trim();
  clearTimeout(cityTimer);
  if (q.length < 2) { cityResults = []; $('city-results').replaceChildren(); return; }
  cityTimer = setTimeout(async () => {
    const seq = ++citySeq;
    try {
      const list = await call(api.searchCity, q);
      if (seq !== citySeq) return;   // chegou uma busca mais nova
      cityResults = list;
      $('city-results').replaceChildren(...(list.length ? list.map((c) =>
        h('button.city-opt', { type: 'button', onclick: () => pickCity(c) },
          icon('pin'), h('b', { text: c.name }), h('span', { text: [c.admin, c.country].filter(Boolean).join(', ') }))
      ) : [h('p.hint', { text: 'Nenhuma cidade encontrada.' })]));
    } catch (e) {
      if (seq === citySeq) $('city-results').replaceChildren(h('p.hint', { text: e.message }));
    }
  }, 300);
}

async function saveSettings(ev) {
  ev.preventDefault();
  const payload = { githubUser: $('gh-user').value.trim() };
  if (pendingCity !== undefined) payload.city = pendingCity;
  const token = $('gh-token').value.trim();
  if (token) payload.githubToken = token;
  else if ($('gh-token-clear').checked) payload.githubToken = null;

  const before = state.settings;
  try {
    state.settings = await call(api.saveSettings, payload);
  } catch (e) {
    $('settings-error').textContent = e.message;
    return;
  }
  $('settings').close();

  if (pendingCity !== undefined) { state.weather = null; loadWeather(true); }
  if (before.githubUser !== state.settings.githubUser || 'githubToken' in payload) { state.gh = null; loadGithub(true); }
}

/* =============== ligações =============== */
function wire() {
  $('refresh').append(icon('refresh'));
  $('open-settings').append(icon('settings'));
  $('close').append(icon('close'));
  $('cal-prev').append(icon('prev'));
  $('cal-next').append(icon('next'));
  $('cal-add').append(icon('plus'));
  $('task-add').append(icon('plus'));

  $('close').addEventListener('click', () => api.close());
  $('open-settings').addEventListener('click', openSettings);
  $('refresh').addEventListener('click', async () => {
    const btn = $('refresh');
    btn.classList.add('spin');
    await Promise.allSettled([loadWeather(true), loadGithub(true), pollSystem()]);
    btn.classList.remove('spin');
  });

  $('cal-prev').addEventListener('click', () => { cal.view = new Date(cal.view.getFullYear(), cal.view.getMonth() - 1, 1); renderCalendar(); });
  $('cal-next').addEventListener('click', () => { cal.view = new Date(cal.view.getFullYear(), cal.view.getMonth() + 1, 1); renderCalendar(); });
  $('cal-today').addEventListener('click', () => { resetCalendar(); renderCalendar(); });

  $('cal-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('cal-text').value.trim();
    if (!text) return $('cal-text').focus();
    (state.events[cal.sel] ||= []).push({ id: uid(), time: $('cal-time').value, text });
    $('cal-text').value = '';
    $('cal-time').value = '';
    renderCalendar();
    persistEvents();
  });

  $('task-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('task-text').value.trim();
    if (!text) return;
    state.tasks.unshift({ id: uid(), text, done: false });
    $('task-text').value = '';
    renderTasks();
    persistTasks();
  });
  $('tasks-clear').addEventListener('click', () => {
    state.tasks = state.tasks.filter((t) => !t.done);
    renderTasks();
    persistTasks();
  });

  $('settings-form').addEventListener('submit', saveSettings);
  $('settings-cancel').addEventListener('click', () => $('settings').close());
  $('city-q').addEventListener('input', searchCity);
  $('city-q').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();               // Enter aqui escolhe a cidade, não salva o formulário
    if (cityResults[0]) pickCity(cityResults[0]);
  });

  // Dicas: qualquer elemento com data-tip. Os gráficos (.tip-zone) cuidam das próprias.
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest?.('[data-tip]');
    if (t) Tip.show(t.dataset.tip, e);
    else if (!e.target.closest?.('.tip-zone')) Tip.hide();
  });

  // Esc: sai do campo de texto; fora dele, fecha o painel.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('settings').open) return;
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) a.blur();
    else api.close();
  });
}

async function init() {
  wire();
  resetCalendar();
  try {
    Object.assign(state, await call(api.state));
  } catch { /* segue com o estado vazio */ }
  if (state.version) $('brand-sub').textContent = `Painel · v${state.version}`;
  ensureTaskIds();
  tick();
  renderCalendar();
  renderTasks();
  pollSystem();
  setInterval(pollSystem, 2000);
  loadWeather(false);
  loadGithub(false);
  setInterval(() => loadWeather(false), 10 * 60e3);
  setInterval(() => loadGithub(false), 30 * 60e3);

  const s = state.settings;
  if (!s.city && !s.githubUser && !s.hasToken) openSettings();
}

init();
