// Cores do Painel e do Cofre em cada tema: só tons da família do tema (mais neutros), com
// as áreas ainda distinguíveis umas das outras, e o que é perigo continua vermelho.
//
// Roda no executável empacotado (ou no código, com ULTRON_DEV=1), invisível. Nada de rede:
// a pasta de dados é nova (sem cidade nem GitHub) e os cartões são desenhados com dados
// inventados, chamando as próprias funções das páginas.
//
// Fotos de cada tema em screenshots/ (ou ULTRON_SHOTS): painel-<tema>.png e cofre-<tema>.png.
const { test, expect, _electron: electron } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { decodePng } = require('./png');

const ROOT = path.join(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'ULTRON.exe');
const SHOTS = process.env.ULTRON_SHOTS || path.join(ROOT, 'screenshots');
const DEV = !!process.env.ULTRON_DEV;

// faixa de matiz (graus) de cada tema: a cor principal e os tons vizinhos
const FAMILY = { sharingan: [335, 45], dharmachakra: [12, 62], mangekyo: [85, 175], rinnegan: [235, 330] };

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

// Pixels coloridos (saturados e não muito escuros): quantos há e quantos estão fora da faixa do tema.
function hues(png, [from, to]) {
  const { px } = decodePng(png);
  let out = 0, all = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (max < 90 || d < 50) continue;
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    all++;
    if (from < to ? h < from || h > to : h < from && h > to) out++;
  }
  return { all, out };
}
// A tela inteira na cor do tema. Conta pixels, não porcentagem: um cartão pequeno em azul é
// menos de 1% da cor da tela. A folga é para o serrilhado de um tom em cima do outro.
function expectFamily(png, range, what) {
  const { all, out } = hues(png, range);
  expect(all, `${what}: há cor na tela`).toBeGreaterThan(3000);
  expect(out, `${what}: pixels fora da família do tema`).toBeLessThan(40);
}

// "rgb(1, 2, 3)" ou "color(srgb 0.1 0.2 0.3)" em OKLab (diferença de cor como o olho vê)
function oklab(css) {
  const n = css.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number);
  const c = (css.startsWith('rgb') ? n.slice(0, 3).map((v) => v / 255) : n.slice(0, 3)).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2]);
  const m = Math.cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2]);
  const s = Math.cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const apart = (a, b) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]));

// Preenche os cartões do Painel com dados inventados.
const fillPanel = (page) => page.evaluate(() => {
  document.getElementById('settings').close();
  const day = (n) => { const t = new Date(); return dayKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n)); };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const days = {};
  for (let i = -364; i <= 0; i++) if (rnd() > 0.4) { const h = Number((rnd() ** 1.6 * 9 + 0.4).toFixed(1)); days[day(i)] = { h, c: 1 + Math.floor(h * 2) }; }
  const city = { name: 'Cidade', admin: 'Estado', country: 'País' };
  const wave = (i) => Math.sin(((i - 3) / 24) * 6.28);
  renderWeather({
    city, current: { code: 1, isDay: true, temp: 24, feels: 25, humidity: 58, wind: 12, windDir: 120, pressure: 1016 },
    hourly: Array.from({ length: 24 }, (_, i) => ({ time: `${day(0)}T${String(i).padStart(2, '0')}:00`, temp: 22 + 6 * wave(i), humidity: Math.round(60 - 20 * wave(i)), pop: 10 })),
    daily: [0, 2, 3, 61, 95, 80, 1].map((code, i) => ({ date: day(i), code, max: 26 + (i % 3), min: 15 + (i % 4), pop: 20 + i * 5, uv: 7, sunrise: `${day(i)}T05:24`, sunset: `${day(i)}T19:08` }))
  });
  state.gh = {
    fetchedAt: Date.now(), withToken: true, repoCount: 18, privateRepos: 7, stars: 42, name: 'Fulano', login: 'fulano', url: '#', avatar: '',
    totals: { commits: 1284, hours: 612, activeDays: 201, currentStreak: 9, longestStreak: 23, bestDay: { h: 9.2, date: day(-40) } },
    languages: [['A', 34], ['B', 22], ['C', 15], ['D', 11], ['E', 8], ['F', 6], ['Outros', 4, true]].map(([name, pct, other]) => ({ name, pct, other })),
    start: day(-364 - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 364).getDay()), days,
    hourOfDay: [3, 1, 0, 0, 0, 1, 4, 12, 31, 52, 60, 48, 22, 35, 66, 81, 74, 58, 40, 44, 52, 38, 20, 9], weekdayHours: [34, 98, 112, 121, 104, 96, 47],
    topRepos: [['um', 'A', 412], ['dois', 'B', 233], ['tres', 'C', 151]].map(([name, language, commits]) => ({ name, language, commits, private: true }))
  };
  renderGithub(state.gh);
  document.querySelector('.avatar').style.visibility = 'hidden';
  state.events = { [day(0)]: [{ id: 'a', time: '14:30', text: 'Reunião' }], [day(1)]: [{ id: 'b', time: '09:00', text: 'Dentista' }] };
  state.tasks = [{ id: '1', text: 'Uma', done: false }, { id: '2', text: 'Duas', done: true }];
  renderCalendar();
  renderTasks();
});

const css = (page, sel, prop) => page.locator(sel).evaluateAll((els, p) => els.map((el) => getComputedStyle(el)[p]), prop);

test('Painel e Cofre: as cores das áreas são tons do tema, distinguíveis, e o perigo continua vermelho', async () => {
  test.setTimeout(90_000);
  if (!DEV) expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);
  fs.mkdirSync(SHOTS, { recursive: true });
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-e2e-painel-'));
  const app = await electron.launch({
    ...(DEV ? {} : { executablePath: EXE }),
    // --disable-lcd-text: sem a franja colorida do ClearType nas letras brancas, que entraria na conta
    args: [...(DEV ? [ROOT] : []), '--ultron-hidden', '--disable-lcd-text', `--user-data-dir=${userData}`],
    env: { ...process.env, ...(DEV ? { ULTRON_DEV: '1' } : {}) }
  });
  try {
    const bar = await app.firstWindow();
    await expect(bar.locator('#dash-btn')).toBeVisible();
    const [dash] = await Promise.all([app.waitForEvent('window'), bar.locator('#dash-btn').click()]);
    await expect(dash.locator('#settings')).toBeVisible();
    await fillPanel(dash);

    const [vault] = await Promise.all([app.waitForEvent('window'), bar.locator('#vault-btn').click()]);
    await expect(vault.locator('#lock-view')).toBeVisible();

    // todos os temas do app estão na tabela lá de cima
    expect(await bar.evaluate(() => window.ULTRON_THEMES.map((t) => t.id))).toEqual(Object.keys(FAMILY));
    const seen = { tiles: new Set(), danger: new Set() };
    for (const [id, range] of Object.entries(FAMILY)) {
      await bar.evaluate((t) => window.ULTRON_THEME.set(t), id);
      for (const page of [dash, vault]) await expect(page.locator('html')).toHaveAttribute('data-theme', id);

      /* ---- Painel ---- */
      const png = await dash.screenshot({ path: path.join(SHOTS, `painel-${id}.png`), animations: 'disabled' });
      expectFamily(png, range, `Painel em ${id}`);
      // campo de hora: o pedaço em edição não fica com o azul do sistema
      await dash.locator('#cal-time').fill('14:30');
      await dash.locator('#cal-time').focus();
      const field = hues(await dash.locator('#cal-time').screenshot({ animations: 'disabled' }), range);
      expect(field.out, `${id}: azul no campo de hora`).toBeLessThan(10);
      await dash.locator('#cal-time').blur();

      // rosca: fatias vizinhas (e a última com a primeira) bem diferentes
      const slices = await css(dash, '.donut-seg', 'stroke');
      expect(slices).toHaveLength(7);
      slices.forEach((c, i) => expect(apart(c, slices[(i + 1) % slices.length]), `${id}: fatias ${i} e ${i + 1}`).toBeGreaterThan(0.08));
      // mapa de calor: do mais escuro ao mais claro, em degraus que se notam
      const heat = (await css(dash, '.hm-key', 'backgroundColor')).slice(1).map((c) => oklab(c)[0]);
      heat.slice(1).forEach((l, i) => expect(l - heat[i], `${id}: degrau ${i + 1} do mapa`).toBeGreaterThan(0.05));
      // números do GitHub, pastilhas do topo, temperatura e umidade: vizinhos diferentes
      const tiles = await css(dash, '.tile strong', 'color');
      tiles.slice(1).forEach((c, i) => expect(apart(c, tiles[i]), `${id}: quadros ${i} e ${i + 1}`).toBeGreaterThan(0.05));
      seen.tiles.add(tiles.join());
      const pills = await css(dash, '.pill .ps-label', 'color');
      expect(new Set(pills).size, `${id}: pastilhas do topo`).toBe(4);
      const [temp] = await css(dash, '.hourly-line', 'stroke'), [hum] = await css(dash, '.hourly-hum', 'stroke');
      expect(apart(temp, hum), `${id}: temperatura e umidade`).toBeGreaterThan(0.1);
      // calendário: compromisso e commits (fora do dia escolhido, onde as marcas são pretas)
      const [ev] = await css(dash, '.cal-d:not(.sel) .marks i.ev', 'backgroundColor'), [gh] = await css(dash, '.cal-d:not(.sel) .marks i.gh', 'backgroundColor');
      expect(apart(ev, gh), `${id}: marcas do calendário`).toBeGreaterThan(0.1);
      // repositórios: a barra se destaca do trilho cinza (3:1, o mínimo para gráficos)
      const ratio = await dash.locator('.c-repos').evaluate((card) => {
        const c = document.createElement('canvas').getContext('2d');
        const light = (...layers) => {
          for (const v of layers) { c.fillStyle = v; c.fillRect(0, 0, 1, 1); }
          const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
        };
        const probe = card.appendChild(document.createElement('i'));
        probe.style.color = 'var(--accent)';
        const bar = getComputedStyle(probe).color;
        probe.remove();
        return light(bar) / light('#16171a', getComputedStyle(card.querySelector('.track')).backgroundColor);
      });
      expect(ratio, `${id}: barra dos repositórios no trilho`).toBeGreaterThan(3);

      /* ---- Cofre: bloqueado, com entradas e o aviso de exclusão ---- */
      await vault.evaluate(() => {
        document.getElementById('vault-view').hidden = true;
        document.getElementById('lock-view').hidden = false;
        document.getElementById('master').focus();
      });
      await expect.poll(async () => inFamily((await css(vault, '#master', 'borderTopColor'))[0], range), { message: `${id}: campo da senha mestra na cor do tema` }).toBe(true);
      const lock = hues(await vault.screenshot({ animations: 'disabled' }), range);
      expect(lock.out, `Cofre bloqueado em ${id}: pixels fora da família do tema`).toBeLessThan(40);
      await vault.evaluate(() => {
        state.entries = ['Correio', 'Banco'].map((title, i) => ({ id: String(i), title, updated: Date.now(), fields: [{ id: 'u', type: 'username', label: '', value: 'fulano', filled: true }, { id: 'p', type: 'password', label: '', value: '', filled: true }] }));
        state.sel = '0';
        for (const n of ['vault-view', 'search-wrap', 'new', 'lock']) document.getElementById(n).hidden = false;
        document.getElementById('lock-view').hidden = true;
        renderList();
        renderDetail();
      });
      const box = await vault.screenshot({ path: path.join(SHOTS, `cofre-${id}.png`), animations: 'disabled' });
      expectFamily(box, range, `Cofre em ${id}`);
      const danger = await vault.locator('#confirm-ok').evaluate((el) => `${getComputedStyle(el).backgroundImage} ${getComputedStyle(el).borderTopColor}`);
      expect(danger, 'o botão de excluir tem cor').toMatch(/rgb/);
      seen.danger.add(danger);
    }
    expect(seen.tiles.size, 'cada tema tem os próprios tons').toBe(Object.keys(FAMILY).length);
    expect(seen.danger.size, 'excluir tem a mesma cor em todos os temas').toBe(1);
    const [red, green, blue] = [...seen.danger][0].match(/rgb\((\d+), (\d+), (\d+)\)/).slice(1).map(Number);
    expect(red).toBeGreaterThan(200);
    expect(Math.max(green, blue)).toBeLessThan(120);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

// a cor (já calculada) tem o tom do tema? Cinza não vale.
function inFamily(color, [from, to]) {
  const [, a, b] = oklab(color);
  if (Math.hypot(a, b) < 0.02) return false;
  const n = color.match(/-?[\d.]+(?:e-?\d+)?/g).slice(0, 3).map(Number);
  const max = Math.max(...n), d = max - Math.min(...n);
  const h = ((n[0] === max ? ((n[1] - n[2]) / d) % 6 : n[1] === max ? (n[2] - n[0]) / d + 2 : (n[0] - n[1]) / d + 4) * 60 + 360) % 360;
  return from < to ? h >= from && h <= to : h >= from || h <= to;
}
