// Layout da barra (Tema e Cofre à esquerda do símbolo da Central, símbolo no centro
// exato), vidro neutro com os acentos do tema e a troca de temas no próprio botão, no executável
// empacotado (dist/win-unpacked/ULTRON.exe). Pasta de dados isolada
// (--user-data-dir) e modo invisível (--ultron-hidden), como em packaged.spec.js.
//
// Screenshots da barra em cada tema, sobre um wallpaper claro e um escuro (a barra
// é vidro), e um close de cada emblema ampliado vão para screenshots/ na raiz do projeto (ignorada pelo git) ou para a
// pasta em ULTRON_SHOTS.
const { test, expect, _electron: electron } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { decodePng } = require('./png');

const EXE = path.join(__dirname, '..', 'dist', 'win-unpacked', 'ULTRON.exe');
const SHOTS = process.env.ULTRON_SHOTS || path.join(__dirname, '..', 'screenshots');

// Acentos de cada tema (themes.js) que precisam aparecer dentro dos botões.
const ACCENTS = {
  sharingan: { icon: 'rgb(255, 77, 87)', border: 'rgba(255, 42, 54, 0.5)', hover: 'rgb(255, 122, 26)', onIcon: 'rgb(255, 255, 255)' },
  dharmachakra: { icon: 'rgb(255, 210, 61)', border: 'rgba(255, 200, 0, 0.5)', hover: 'rgb(255, 230, 128)', onIcon: 'rgb(23, 16, 3)' },
  mangekyo: { icon: 'rgb(67, 236, 143)', border: 'rgba(24, 224, 112, 0.5)', hover: 'rgb(155, 255, 94)', onIcon: 'rgb(2, 19, 10)' },
  rinnegan: { icon: 'rgb(189, 128, 255)', border: 'rgba(168, 85, 255, 0.5)', hover: 'rgb(234, 123, 255)', onIcon: 'rgb(255, 255, 255)' }
};
const THEMES = Object.keys(ACCENTS);
const NAMES = ['Sharingan', 'Dharmachakra', 'Mangekyō', 'Rinnegan'];
// botões com função (os reservados, "Em breve", são mais apagados de propósito)
const BUTTONS = ['#theme-btn', '#vault-btn', '#wall-btn', '#dash-btn', '#desk-btn', '#wa-btn'];
// ordem dos botões de cada lado, de fora para o centro e do centro para fora
const LEFT = ['wall-btn', 'vault-btn', 'desk-btn', 'slot-l-btn'];
const RIGHT = ['slot-r-btn', 'wa-btn', 'dash-btn', 'theme-btn'];
const BTN_GAP = 25.6;  // distância entre um botão e o próximo (16 px + 60%)

const cssVar = (page, name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

// A camada que gira na imagem (.eye-turn) está girando: animação eye-spin rodando e o
// ângulo muda entre duas leituras.
async function expectSpinning(page) {
  const anim = await page.evaluate(() => {
    const el = document.querySelector('#orb .eye-turn');
    return el ? el.getAnimations().map((a) => ({ name: a.animationName, state: a.playState })) : null;
  });
  expect(anim).toContainEqual({ name: 'eye-spin', state: 'running' });
  // Quem gira é a placa de vídeo e a página fica dormindo: o ângulo só vale depois que a animação
  // começou (no primeiro quadro da janela) e lido dentro de um quadro.
  await page.evaluate(() => Promise.all(document.querySelector('#orb .eye-turn').getAnimations().map((x) => x.ready)));
  const angle = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() =>
    done(getComputedStyle(document.querySelector('#orb .eye-turn')).transform))));
  const a = await angle();
  await page.waitForTimeout(700);
  const b = await angle();
  expect(a).not.toBe(b);
}

// O botão Tema se abre no lugar e vira a fileira de olhos, um por tema.
const railSettled = (bar) => bar.locator('#theme-switch').evaluate(async (el) => {
  await Promise.allSettled(el.getAnimations({ subtree: true })
    .filter((a) => a instanceof CSSTransition).map((a) => a.finished));
});

async function openRail(bar) {
  await bar.locator('#theme-btn').click();
  await expect(bar.locator('#theme-btn')).toHaveAttribute('aria-expanded', 'true');
  await railSettled(bar);
  await expect(bar.locator('#theme-rail')).toBeVisible();
}

async function railClosed(bar) {
  await expect(bar.locator('#theme-btn')).toHaveAttribute('aria-expanded', 'false');
  await railSettled(bar);
  await expect(bar.locator('#theme-rail')).toBeHidden();
}

async function closeRail(bar) {
  await bar.keyboard.press('Escape');
  await railClosed(bar);
}

const activeTheme = (bar) => bar.evaluate(() => document.documentElement.dataset.theme);

// Dois cliques: abre a fileira e escolhe o olho.
async function pickTheme(bar, id) {
  await openRail(bar);
  await bar.locator(`[data-theme-id="${id}"]`).click();
  await expect(bar.locator('html')).toHaveAttribute('data-theme', id);
  await railClosed(bar);
}

// A janela é transparente: o que aparece atrás do vidro é o wallpaper. No teste,
// um "wallpaper" claro ou escuro é pintado no fundo da página só durante o print.
const WALLPAPERS = {
  claro: 'linear-gradient(100deg, #f7f4ec 0%, #dde8f3 40%, #fff6dc 70%, #e9efe6 100%)',
  escuro: 'linear-gradient(100deg, #0a101c 0%, #1b2431 40%, #160f13 70%, #0d1714 100%)'
};
const backdrop = (bar, bg) => bar.evaluate((b) => {
  const st = document.documentElement.style;
  if (b) st.background = b;
  else st.removeProperty('background');
}, bg || null);

async function shoot(bar, name) {
  await bar.mouse.move(0, 0);
  // sem anel de foco (fechar a fileira devolve o foco ao botão Tema)
  await bar.evaluate(() => document.activeElement && document.activeElement.blur());
  await bar.waitForTimeout(400);       // termina transições de hover
  fs.mkdirSync(SHOTS, { recursive: true });
  const cmd = await bar.locator('.cmd').boundingBox();
  for (const [wall, bg] of Object.entries(WALLPAPERS)) {
    await backdrop(bar, bg);
    await bar.screenshot({ path: path.join(SHOTS, `barra-${name}-${wall}.png`) });
    // zoom dos dois lados: imagem, nome, os quatro botões da esquerda e o símbolo
    // da Central; o símbolo, os quatro botões da direita e as informações adicionais
    await bar.screenshot({ path: path.join(SHOTS, `barra-${name}-${wall}-esquerda.png`), clip: { x: 0, y: 0, width: cmd.x + 120, height: 36 } });
    const w = await bar.evaluate(() => innerWidth);
    await bar.screenshot({ path: path.join(SHOTS, `barra-${name}-${wall}-direita.png`), clip: { x: cmd.x - 120, y: 0, width: w - cmd.x + 120, height: 36 } });
  }
  await backdrop(bar, null);
}

// Simula outra largura de tela na barra (o monitor desta máquina tem uma só).
const emulateWidth = (app, width) => app.evaluate(({ BrowserWindow }, w) => {
  const wc = BrowserWindow.getAllWindows()[0].webContents;
  if (!w) return wc.disableDeviceEmulation();
  wc.enableDeviceEmulation({
    screenPosition: 'desktop', screenSize: { width: w, height: 1080 },
    viewPosition: { x: 0, y: 0 }, viewSize: { width: w, height: 36 }, deviceScaleFactor: 0, scale: 1
  });
}, width);

const rect = (bar, sel) => bar.locator(sel).evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
});

// :hover forçado pelo DevTools. Um hover de mouse sintético some sozinho quando o
// Windows avisa que o mouse de verdade não está na janela (WM_MOUSELEAVE), e a
// conferência da cor do hover falhava às vezes.
const cdpSessions = new WeakMap();
async function forceHover(page, sel, on) {
  let c = cdpSessions.get(page);
  if (!c) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    // um getDocument só: cada novo getDocument troca os ids dos nós
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    c = { cdp, root: root.nodeId, ids: new Map() };
    cdpSessions.set(page, c);
  }
  if (!c.ids.has(sel)) c.ids.set(sel, (await c.cdp.send('DOM.querySelector', { nodeId: c.root, selector: sel })).nodeId);
  await c.cdp.send('CSS.forcePseudoState', { nodeId: c.ids.get(sel), forcedPseudoClasses: on ? ['hover'] : [] });
}

// Ícone, borda, hover e estado ligado de cada botão com as cores do tema.
async function expectButtonAccents(bar, theme) {
  const want = ACCENTS[theme];
  await bar.mouse.move(0, 0);
  for (const sel of BUTTONS) {
    const btn = bar.locator(sel);
    // o Tema mostra o emblema do tema (cores próprias); os outros, o ícone de linha
    if (sel === '#theme-btn') await expectThemeButtonEmblem(bar, theme);
    else await expect(btn.locator(':scope > svg')).toHaveCSS('color', want.icon);
    await expect(btn).toHaveCSS('border-top-color', want.border);
    await forceHover(bar, sel, true);
    await expect(btn).toHaveCSS('border-top-color', want.hover);
    await forceHover(bar, sel, false);
    await expect(btn).toHaveCSS('border-top-color', want.border);
  }
  await bar.mouse.move(0, 0);
  // ligado: fundo cheio e ícone legível (Painel marcado à força só para ler as cores)
  await bar.locator('#dash-btn').evaluate((el) => el.setAttribute('aria-pressed', 'true'));
  await expect.poll(() => bar.locator('#dash-btn').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('linear-gradient');
  await expect(bar.locator('#dash-btn > svg')).toHaveCSS('color', want.onIcon);
  await bar.locator('#dash-btn').evaluate((el) => el.setAttribute('aria-pressed', 'false'));
}

// Botão Tema: o emblema do tema ativo (só ele, nenhum outro), parado e do tamanho
// de um ícone, inteiro dentro do botão.
async function expectThemeButtonEmblem(bar, theme) {
  const btn = bar.locator('#theme-btn');
  await expect(btn.locator('svg')).toHaveCount(1);
  await expect(btn.locator(`.theme-emblem svg[data-emblem="${theme}"]`)).toBeVisible();
  const info = await btn.evaluate((b) => {
    const e = b.querySelector('.theme-emblem');
    const r = e.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    return {
      w: r.width, h: r.height, inside: r.top >= br.top && r.bottom <= br.bottom && r.left >= br.left,
      anims: e.getAnimations({ subtree: true }).length
    };
  });
  expect(info.w).toBe(15);
  expect(info.h).toBe(15);
  expect(info.inside).toBe(true);
  expect(info.anims, 'o emblema do botão Tema fica parado').toBe(0);
}

// Fileira aberta: um olho por tema (o mesmo SVG da imagem ao lado do nome), do
// tamanho do emblema do botão, inteiro dentro dos 36 px da barra; o tema em uso tem
// o traço aceso embaixo e o foco.
async function expectRail(bar, active) {
  const dots = bar.locator('#theme-rail .theme-dot');
  expect(await dots.evaluateAll((els) => els.map((e) => e.dataset.themeId))).toEqual(THEMES);
  expect(await dots.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(NAMES);
  const rail = await rect(bar, '#theme-rail');
  expect(rail.top).toBeGreaterThanOrEqual(0);
  expect(rail.bottom).toBeLessThanOrEqual(36);
  // cabe entre o Painel e a hora, sem encostar em nenhum
  expect(rail.left).toBeGreaterThan((await rect(bar, '#dash-btn')).right + 10);
  expect(rail.right).toBeLessThan((await rect(bar, '#time')).left - 10);
  await expect(bar.locator(`[data-theme-id="${active}"]`)).toBeFocused();
  for (const id of THEMES) {
    const dot = bar.locator(`[data-theme-id="${id}"]`);
    await expect(dot.locator(`svg[data-emblem="${id}"]`)).toBeVisible();
    await expect(dot).toHaveAttribute('aria-checked', String(id === active));
    const info = await dot.evaluate((d) => {
      const eye = d.querySelector('.eye-dot');
      const box = document.createElement('div');
      box.innerHTML = window.ULTRON_THEMES.find((x) => x.id === d.dataset.themeId).emblem;
      const line = getComputedStyle(d, '::after');
      return { w: eye.offsetWidth, h: eye.offsetHeight, same: eye.innerHTML === box.innerHTML, line: line.transform, color: line.backgroundColor };
    });
    expect({ w: info.w, h: info.h, same: info.same }).toEqual({ w: 15, h: 15, same: true });
    expect(info.line === 'none' || info.line === 'matrix(1, 0, 0, 1, 0, 0)', `traço embaixo de ${id}`).toBe(id === active);
  }
}

// Close do emblema ampliado (320 px, 10 px por unidade do desenho), no Painel (a barra só
// tem 36 px de altura), parado e sobre fundo escuro, com 30 px de margem. Devolve o PNG.
async function shootEmblem(page, theme) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate((id) => {
    const t = window.ULTRON_THEMES.find((x) => x.id === id);
    const box = document.createElement('div');
    box.id = 'emblem-close';
    Object.assign(box.style, { position: 'fixed', left: '0', top: '0', width: '380px', height: '380px', padding: '30px', boxSizing: 'border-box', overflow: 'hidden', lineHeight: '0', background: '#111', zIndex: '9999' });
    box.innerHTML = t.emblem;
    // popover: camada superior, por cima do diálogo de configurações do Painel
    box.popover = 'manual';
    Object.assign(box.style, { margin: '0', border: '0', inset: '0 auto auto 0' });
    document.body.append(box);
    box.showPopover();
  }, theme);
  const png = await page.locator('#emblem-close').screenshot({ path: path.join(SHOTS, `emblema-${theme}-ampliado.png`), animations: 'disabled' });
  await page.evaluate(() => document.getElementById('emblem-close').remove());
  return png;
}

// A borda colorida do olho dá a volta inteira: nenhum ponto preto nos anéis de raio `radii`
// (unidades do desenho; o disco vai até 15,5). Como o desenho gira em volta do centro,
// olhar a volta toda vale para qualquer ângulo dele.
function expectBorderIntact(png, theme, radii) {
  const { w, px } = decodePng(png);
  const k = w / 380;                                  // px da imagem por px CSS
  const dark = [];
  for (const r of radii) for (let deg = 0; deg < 360; deg++) {
    const a = (deg * Math.PI) / 180;
    const x = Math.round((190 + Math.cos(a) * r * 10) * k), y = Math.round((190 + Math.sin(a) * r * 10) * k);
    const i = (y * w + x) * 4;
    if (Math.max(px[i], px[i + 1], px[i + 2]) < 110) dark.push(`${r}@${deg}°`);
  }
  expect(dark, `${theme}: pontos pretos na borda do olho`).toEqual([]);
}

// Quantos pontos quase brancos (claros nos três canais) há no close do emblema.
function whitePixels(png) {
  const { px } = decodePng(png);
  let n = 0;
  for (let i = 0; i < px.length; i += 4) if (Math.min(px[i], px[i + 1], px[i + 2]) > 215) n++;
  return n;
}

// Caixa (em px CSS da página) dos pixels do emblema em `sel`, desenhado no lugar
// (mesmos ancestrais, então um corte apareceria aqui), parado no ângulo 0, sem o
// brilho e com o resto da janela escondido.
async function emblemPixels(page, sel) {
  const MARGIN = 12;
  const box = await page.locator(sel).evaluate((el, m) => {
    document.body.style.visibility = 'hidden';
    // o fundo escurecido de um diálogo aberto (configurações do Painel) não é do body
    const sheet = document.styleSheets[0];
    sheet.insertRule('::backdrop { background: none !important; backdrop-filter: none !important; }', sheet.cssRules.length);
    el.style.visibility = 'visible';
    // !important vence até uma animação que o Playwright tenha religado depois de outra foto
    // (animations: 'disabled'); sem ele o brilho em volta do olho entrava na medida
    el.style.setProperty('filter', 'none', 'important');
    el.style.setProperty('animation', 'none', 'important');
    for (const s of el.querySelectorAll('.eye-turn, .emblem-spin')) {
      s.style.setProperty('animation', 'none', 'important');
      s.style.setProperty('transform', 'none', 'important');
    }
    for (const halo of el.querySelectorAll('.eye-halo')) halo.style.setProperty('display', 'none', 'important');
    const r = el.getBoundingClientRect();
    // o recorte não passa da janela (a barra tem só 36 px de altura)
    const x = Math.max(0, r.left - m), y = Math.max(0, r.top - m);
    const right = Math.min(innerWidth, r.right + m), bottom = Math.min(innerHeight, r.bottom + m);
    return { x, y, width: right - x, height: bottom - y, size: r.width };
  }, MARGIN);
  const dpr = await page.evaluate(() => devicePixelRatio);
  // Painel e Cofre são janelas opacas: o emblema é fotografado sobre preto e sobre
  // branco e o alfa sai da diferença (onde não há desenho, os dois fundos aparecem).
  const shotOn = async (color) => {
    await page.evaluate((c) => document.documentElement.style.setProperty('background', c, 'important'), color);
    return decodePng(await page.screenshot({ clip: { x: box.x, y: box.y, width: box.width, height: box.height } }));
  };
  const black = await shotOn('#000');
  const white = await shotOn('#fff');
  await page.locator(sel).evaluate((el) => {
    document.documentElement.style.removeProperty('background');
    document.body.style.removeProperty('visibility');
    const sheet = document.styleSheets[0];
    sheet.deleteRule(sheet.cssRules.length - 1);
    for (const n of [el, ...el.querySelectorAll('.eye-turn, .emblem-spin, .eye-halo')]) {
      n.style.removeProperty('visibility');
      n.style.removeProperty('filter');
      n.style.removeProperty('animation');
      n.style.removeProperty('transform');
      n.style.removeProperty('display');
    }
  });
  const { w, h } = black;
  let l = w, r = -1, t = h, b = -1;
  const rows = new Array(h).fill(0), cols = new Array(w).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, B = black.px, W = white.px;
    const alpha = 255 - ((W[i] - B[i]) + (W[i + 1] - B[i + 1]) + (W[i + 2] - B[i + 2])) / 3;
    rows[y] += alpha / 255;
    cols[x] += alpha / 255;
    if (alpha >= 128) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  }
  expect(r, `${sel}: emblema desenhado`).toBeGreaterThanOrEqual(0);
  const k = (v) => v / dpr;
  return {
    // largura e altura somando a cobertura de cada pixel: na borda, contar pixels inteiros
    // daria 1 a 2 px de diferença entre um disco 48% e outro 52% coberto
    size: box.size, width: k(Math.max(...rows)), height: k(Math.max(...cols)),
    left: box.x + k(l), top: box.y + k(t), right: box.x + k(r + 1), bottom: box.y + k(b + 1),
    // encostou na borda do recorte: o desenho pode continuar além dele
    touchesEdge: l === 0 || t === 0 || r === w - 1 || b === h - 1
  };
}

// Todos os olhos têm o mesmo tamanho no mesmo lugar (nenhum tema parece menor que o outro)
// e nenhum é cortado.
function expectSameSize(disc, eye, where) {
  expect(eye.size, `${where}: mesmo container`).toBe(disc.size);
  expect(disc.touchesEdge || eye.touchesEdge, `${where}: emblema cortado no recorte`).toBe(false);
  expect(Math.abs(eye.width - disc.width), `${where}: largura ${eye.width} e ${disc.width} px`).toBeLessThanOrEqual(0.6);
  expect(Math.abs(eye.height - disc.height), `${where}: altura ${eye.height} e ${disc.height} px`).toBeLessThanOrEqual(0.6);
}

// Os emblemas ampliados lado a lado (320 px cada, mesmo container), parados,
// sobre fundo escuro e claro.
async function shootEmblemsSideBySide(page) {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const [name, bg] of [['escuro', '#111'], ['claro', '#eeeae0']]) {
    await page.evaluate((color) => {
      const box = document.createElement('div');
      box.id = 'emblem-pair';
      Object.assign(box.style, { position: 'fixed', display: 'flex', gap: '40px', padding: '30px', background: color, margin: '0', border: '0', inset: '0 auto auto 0' });
      for (const t of window.ULTRON_THEMES) {
        const cell = document.createElement('div');
        Object.assign(cell.style, { width: '320px', height: '320px', outline: '1px dashed rgba(128, 128, 128, 0.6)' });
        cell.innerHTML = t.emblem;
        const svg = cell.querySelector('svg');
        Object.assign(svg.style, { display: 'block', width: '100%', height: '100%', overflow: 'visible' });
        box.append(cell);
      }
      box.popover = 'manual';
      document.body.append(box);
      box.showPopover();
    }, bg);
    await page.locator('#emblem-pair').screenshot({ path: path.join(SHOTS, `emblemas-lado-a-lado-${name}.png`), animations: 'disabled' });
    await page.evaluate(() => document.getElementById('emblem-pair').remove());
  }
}

// Vidro neutro: o tema não pinta o fundo nem o texto da barra.
async function expectNeutralGlass(bar) {
  expect(await cssVar(bar, '--smoke-top')).toBe('rgba(20, 22, 26, 0.34)');
  expect(await cssVar(bar, '--smoke-bottom')).toBe('rgba(6, 7, 9, 0.56)');
  await expect(bar.locator('#time')).toHaveCSS('color', 'rgb(245, 248, 251)');
  await expect(bar.locator('#status')).toHaveCSS('color', 'rgba(236, 241, 246, 0.84)');
}

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

test('Wallpaper, Cofre, Desktop e Em breve perto do nome, Em breve, WhatsApp, Painel e Tema perto da hora, botões a 25,6 px, Desktop e WhatsApp abrem, botão Tema vira a fileira de olhos, símbolo da Central no centro, vidro com acentos do tema, botão Tema com o emblema, os quatro temas trocam, giram e ficam salvos', async () => {
  test.setTimeout(180_000);
  expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);

  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-theme-e2e-'));
  const launch = () => electron.launch({ executablePath: EXE, args: ['--ultron-hidden', `--user-data-dir=${userData}`] });
  let app = await launch();

  try {
    let bar = await app.firstWindow();
    await expect(bar.locator('#central-btn')).toBeVisible();

    /* ---- ordem: [imagem ULTRON] [Wallpaper][Cofre][Desktop][Em breve] ... (símbolo)
       ... [Em breve][WhatsApp][Painel][Tema] [hora SEG, 21 DEZ] ---- */
    expect(await bar.locator('.side-l .dash-btn').evaluateAll((els) => els.map((e) => e.id))).toEqual(LEFT);
    expect(await bar.locator('.side-r .dash-btn').evaluateAll((els) => els.map((e) => e.id))).toEqual(RIGHT);
    await expect(bar.locator('#desk-btn')).toHaveText('Desktop');
    await expect(bar.locator('#wa-btn')).toHaveText('WhatsApp');
    await expect(bar.locator('#slot-l-btn')).toHaveText('Em breve');
    await expect(bar.locator('#slot-r-btn')).toHaveText('Em breve');
    // a fileira de temas começa fechada, e fora do alcance do teclado
    await expect(bar.locator('#theme-rail')).toBeHidden();
    expect(await bar.locator('#theme-rail').evaluate((el) => el.inert)).toBe(true);
    // CPU e RAM saíram da barra (continuam no Painel)
    await expect(bar.locator('#cpu, #ram, .meter')).toHaveCount(0);
    // (tela estreita: sem os "Em breve" e com os botões mais juntos)
    const measureLayout = async (compact) => {
      const name = await rect(bar, '.who .id strong');
      const status = await rect(bar, '#status');
      const left = [];
      for (const id of LEFT) if (!compact || !id.startsWith('slot')) left.push(await rect(bar, `#${id}`));
      const right = [];
      for (const id of RIGHT) if (!compact || !id.startsWith('slot')) right.push(await rect(bar, `#${id}`));
      const cmd = await rect(bar, '#central-btn');
      const time = await rect(bar, '#time');
      const gaps = (list) => list.slice(1).map((r, i) => r.left - list[i].right);
      const wall = left[0];
      const tema = right[right.length - 1];
      return {
        name, status, wall, tema, cmd, time, innerL: left[left.length - 1], innerR: right[0],
        gaps: [...gaps(left), ...gaps(right)],
        left: wall.left - name.right, right: time.left - tema.right
      };
    };
    {
      const m = await measureLayout();
      // a mesma distância dos dois lados: nome -> Wallpaper e Tema -> hora
      expect(m.left, 'nome ULTRON -> Wallpaper').toBeGreaterThan(20);
      expect(m.left).toBeLessThan(40);
      expect(Math.abs(m.left - m.right), `distâncias ${m.left} x ${m.right}`).toBeLessThan(1.5);
      // de um botão para o outro: 25,6 px (16 px + 60%), em todos
      for (const g of m.gaps) expect(Math.abs(g - BTN_GAP), `distância entre botões ${m.gaps}`).toBeLessThan(1);
      // o símbolo continua sozinho no meio
      expect(m.innerL.right).toBeLessThan(m.cmd.left - 40);
      expect(m.cmd.right).toBeLessThan(m.innerR.left - 40);
      // o status não passa do Wallpaper
      expect(m.status.right).toBeLessThan(m.wall.left);
      console.log('[medidas] distâncias', JSON.stringify({ left: m.left, right: m.right, gaps: m.gaps }));
    }
    // status longo não empurra os botões: corta com reticências
    {
      const before = await rect(bar, '#wall-btn');
      await bar.locator('#status').evaluate((el) => (el.textContent = 'Transcrevendo… um status bem comprido'));
      const after = await rect(bar, '#wall-btn');
      expect(after.left).toBe(before.left);
      expect((await rect(bar, '#status')).right).toBeLessThan(after.left);
      await bar.locator('#status').evaluate((el) => (el.textContent = 'Pronto'));
    }

    /* ---- informações adicionais: hora e "SEG, 21 DEZ", mesma fonte e cor, o dia um pouco menor ---- */
    {
      await expect(bar.locator('#date')).toHaveText(/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3}, \d{1,2} [A-ZÇ]{3}$/);
      await expect(bar.locator('#time')).toHaveText(/^\d{2}:\d{2}$/);
      const font = (sel) => bar.locator(sel).evaluate((el) => {
        const c = getComputedStyle(el);
        return { family: c.fontFamily, weight: c.fontWeight, color: c.color, size: parseFloat(c.fontSize) };
      });
      const t = await font('#time');
      const d = await font('#date');
      expect({ family: d.family, weight: d.weight, color: d.color }).toEqual({ family: t.family, weight: t.weight, color: t.color });
      expect(d.size).toBeLessThan(t.size);
      expect(d.size).toBeGreaterThan(t.size - 4);
      expect(d.size).toBeGreaterThan(10.5);     // maior que antes
      const gap = (await rect(bar, '#date')).left - (await rect(bar, '#time')).right;
      expect(gap, 'folga entre hora e dia').toBeGreaterThanOrEqual(10);
    }

    /* ---- Tema, Cofre, Wallpaper, Desktop e WhatsApp: ícone + texto, mesmo estilo do Painel ---- */
    const themeBtn = bar.locator('#theme-btn');
    const vaultBtn = bar.locator('#vault-btn');
    await expect(themeBtn.locator('.theme-emblem svg[data-emblem="sharingan"]')).toBeVisible();
    await expect(themeBtn).toHaveText('Tema');
    await expect(vaultBtn.locator('svg')).toBeVisible();
    await expect(vaultBtn).toHaveText('Cofre');
    const style = (sel) => bar.locator(sel).evaluate((el) => {
      const c = getComputedStyle(el);
      return { h: el.getBoundingClientRect().height, radius: c.borderRadius, font: c.font, padding: c.padding, cls: el.className };
    });
    for (const sel of ['#vault-btn', '#theme-btn', '#wall-btn', '#desk-btn', '#wa-btn']) {
      expect(await style(sel), sel).toEqual(await style('#dash-btn'));
    }
    // os reservados: mesma pastilha, borda tracejada e mais apagados; clicar só avisa "Em breve"
    for (const sel of ['#slot-l-btn', '#slot-r-btn']) {
      const s = await style(sel);
      const d = await style('#dash-btn');
      expect({ h: s.h, radius: s.radius, font: s.font, padding: s.padding }).toEqual({ h: d.h, radius: d.radius, font: d.font, padding: d.padding });
      await expect(bar.locator(sel)).toHaveCSS('border-top-style', 'dashed');
      await bar.locator('#status').evaluate((el) => (el.textContent = 'Pronto'));
      await bar.locator(sel).click();
      await expect(bar.locator('#status')).toHaveText('Em breve');
    }
    await expect(bar.locator('#status')).toHaveText('Pronto', { timeout: 5000 });

    /* ---- Desktop abre a Área de Trabalho e WhatsApp abre o WhatsApp Desktop ----
       (o shell do Windows é trocado por um espião: nada abre de verdade no teste) */
    {
      await app.evaluate(({ shell }) => {
        globalThis.__opened = [];
        shell.openPath = async (p) => { globalThis.__opened.push(['path', p]); return ''; };
        shell.openExternal = async (u) => { globalThis.__opened.push(['url', u]); };
      });
      await bar.locator('#desk-btn').click();
      await bar.locator('#wa-btn').click();
      await expect.poll(() => app.evaluate(() => globalThis.__opened.length)).toBe(2);
      const opened = await app.evaluate(() => globalThis.__opened);
      // a pasta Desktop dentro da pasta do usuário (C:\\Users\\<usuário>\\Desktop)
      const desktop = path.join(os.homedir(), 'Desktop');
      expect(opened[0]).toEqual(['path', desktop]);
      expect(fs.existsSync(desktop), `pasta ${desktop}`).toBe(true);
      // a versão da Store, pelo id do app (ou o protocolo whatsapp:, se não houver)
      const store = fs.existsSync(path.join(process.env.LOCALAPPDATA, 'Packages', '5319275A.WhatsAppDesktop_cv1g1gvanyjgm'));
      expect(opened[1]).toEqual(store ? ['path', 'shell:AppsFolder\\5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App'] : ['url', 'whatsapp://']);
      await expect(bar.locator('#status')).toHaveText('Pronto');
      // se o Windows recusar, o status avisa
      await app.evaluate(({ shell }) => {
        shell.openPath = async () => 'falhou';
        shell.openExternal = async () => { throw new Error('falhou'); };
      });
      await bar.locator('#desk-btn').click();
      await expect(bar.locator('#status')).toHaveText('Sem Desktop');
      await bar.locator('#wa-btn').click();
      await expect(bar.locator('#status')).toHaveText('Sem WhatsApp');
      await bar.locator('#status').evaluate((el) => (el.textContent = 'Pronto'));
    }
    // abre o cofre
    const [vault] = await Promise.all([app.waitForEvent('window'), vaultBtn.click()]);
    await expect(vault).toHaveTitle('ULTRON · Cofre');
    await expect(vaultBtn).toHaveAttribute('aria-pressed', 'true');
    await vault.locator('#close').click({ noWaitAfter: true }).catch(() => {});
    await expect(vaultBtn).toHaveAttribute('aria-pressed', 'false');

    /* ---- emblema 10% maior (24 → 26,4 px), inteiro dentro dos 36 px ---- */
    {
      const eye = await rect(bar, '#orb');
      expect(eye.width).toBeGreaterThan(26);
      expect(eye.width).toBeLessThan(27);
      expect(eye.top).toBeGreaterThanOrEqual(0);
      expect(eye.bottom).toBeLessThanOrEqual(36);
    }

    /* ---- símbolo da Central no centro exato da barra, em várias larguras ---- */
    for (const width of [1096, 1280, 1366, 1536, 1920, 2560]) {
      const compact = width < 1300;
      await emulateWidth(app, width);
      await expect.poll(() => bar.evaluate(() => innerWidth)).toBe(width);
      await bar.waitForTimeout(150);
      const barBox = await rect(bar, '.bar');
      const cmd = await rect(bar, '#central-btn');
      const center = (cmd.left + cmd.right) / 2;
      expect(Math.abs(center - (barBox.left + barBox.right) / 2), `centro em ${width}px`).toBeLessThan(3);
      expect(cmd.width, `largura do símbolo em ${width}px`).toBeLessThanOrEqual(32);
      // nada se sobrepõe, as distâncias não mudam e nada sai da tela
      {
        const m = await measureLayout(compact);
        expect(m.innerL.right).toBeLessThan(cmd.left);
        expect(m.innerR.left).toBeGreaterThan(cmd.right);
        expect(Math.abs(m.left - m.right), `distâncias em ${width}px`).toBeLessThan(1.5);
        for (const g of m.gaps) expect(Math.abs(g - (compact ? 12 : BTN_GAP)), `botões em ${width}px`).toBeLessThan(1);
      }
      expect((await rect(bar, '#orb')).left).toBeGreaterThanOrEqual(0);
      expect((await rect(bar, '.clock')).right).toBeLessThanOrEqual(width);
      // com a fileira de temas aberta também cabe tudo, com o símbolo no centro
      await openRail(bar);
      {
        const c = await rect(bar, '#central-btn');
        expect(Math.abs((c.left + c.right) / 2 - width / 2), `centro com a fileira aberta em ${width}px`).toBeLessThan(3);
        expect((await rect(bar, '.clock')).right, `hora com a fileira aberta em ${width}px`).toBeLessThanOrEqual(width);
      }
      await closeRail(bar);
    }
    await emulateWidth(app, 0);

    /* ---- tema padrão: Sharingan ---- */
    await expect(bar.locator('html')).toHaveAttribute('data-theme', 'sharingan');
    await expect(bar.locator('#orb svg[data-emblem="sharingan"]')).toHaveCount(1);
    // o disco vermelho fica parado e só o desenho preto (lâminas e anel) gira
    expect(await bar.locator('#orb').evaluate((eye) => ({
      disc: eye.querySelector('svg[data-emblem] > circle').getAttribute('r'),
      still: eye.querySelectorAll('svg[data-emblem] .emblem-spin').length,
      blades: eye.querySelector('.eye-turn .emblem-spin > path').getAttribute('fill-rule')
    }))).toEqual({ disc: '15.5', still: 0, blades: 'evenodd' });
    // o emblema aparece várias vezes na página: os ids de um tema não podem cair no desenho de outro
    expect(await bar.evaluate(() => {
      const bad = [], owner = new Map();
      for (const t of window.ULTRON_THEMES) {
        const box = document.createElement('div');
        box.innerHTML = t.emblem;
        const ids = new Set([...box.querySelectorAll('[id]')].map((e) => e.id));
        for (const id of ids) { if (owner.has(id)) bad.push(`${id}: ${owner.get(id)} e ${t.id}`); owner.set(id, t.id); }
        for (const [, id] of t.emblem.matchAll(/(?:url\(|href=")#([\w-]+)/g)) if (!ids.has(id)) bad.push(`${t.id}: falta ${id}`);
      }
      return bad;
    }), 'ids dos emblemas').toEqual([]);
    expect(await cssVar(bar, '--primary')).toBe('#ff2a36');
    expect(await cssVar(bar, '--secondary')).toBe('#ff7a1a');
    // no Sharingan o meio do símbolo continua laranja
    await expect(bar.locator('#central-btn .core-dot')).toHaveCSS('fill', 'rgb(255, 122, 26)');
    await expectSpinning(bar);
    const discOrb = await emblemPixels(bar, '#orb');
    const discBtn = await emblemPixels(bar, '#theme-btn .theme-emblem');
    await expectNeutralGlass(bar);
    await expectButtonAccents(bar, 'sharingan');
    await shoot(bar, 'sharingan');

    /* ---- botão Tema: vira a fileira de olhos no próprio lugar, sem abrir janela ---- */
    {
      const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
      const before = await windows();
      const closed = await rect(bar, '#theme-switch');
      const time = await rect(bar, '#time');
      const core = await rect(bar, '#central-btn');
      await openRail(bar);
      expect(await windows(), 'nenhuma janela nova').toBe(before);
      await expectRail(bar, 'sharingan');
      // cresce para a esquerda: a hora e o símbolo da Central não saem do lugar
      expect((await rect(bar, '#time')).left).toBeCloseTo(time.left, 0);
      expect(Math.abs((await rect(bar, '#central-btn')).left - core.left)).toBeLessThan(1);
      await backdrop(bar, WALLPAPERS.escuro);
      fs.mkdirSync(SHOTS, { recursive: true });
      const w = await bar.evaluate(() => innerWidth);
      await bar.screenshot({ path: path.join(SHOTS, 'fileira-de-temas.png'), clip: { x: w - 620, y: 0, width: 620, height: 36 } });
      await backdrop(bar, null);

      // teclado: as setas trocam na hora e dão a volta; Esc fecha e devolve o foco
      await bar.keyboard.press('ArrowRight');
      await expect(bar.locator('html')).toHaveAttribute('data-theme', 'dharmachakra');
      await expect(bar.locator('[data-theme-id="dharmachakra"]')).toBeFocused();
      await expect(bar.locator('#status')).toHaveText('Dharmachakra');
      await bar.keyboard.press('ArrowLeft');
      await bar.keyboard.press('ArrowLeft');
      await expect(bar.locator('html')).toHaveAttribute('data-theme', THEMES.at(-1));
      await bar.keyboard.press('ArrowRight');
      await expect(bar.locator('html')).toHaveAttribute('data-theme', 'sharingan');
      await closeRail(bar);
      await expect(bar.locator('#theme-btn')).toBeFocused();
      // fechado: o botão volta à largura de antes
      await expect.poll(async () => Math.abs((await rect(bar, '#theme-switch')).width - closed.width)).toBeLessThan(0.5);

      // clicar em outro lugar da barra também fecha
      await openRail(bar);
      await bar.locator('#time').click();
      await railClosed(bar);
      expect(await activeTheme(bar)).toBe('sharingan');

      // clique duplo no botão: abre e só; o segundo clique não escolhe um olho sem querer
      await bar.locator('#theme-btn').dblclick();
      await bar.waitForTimeout(400);
      await expect(bar.locator('#theme-btn')).toHaveAttribute('aria-expanded', 'true');
      expect(await activeTheme(bar)).toBe('sharingan');
      await closeRail(bar);

      // roda do mouse em cima do botão, sem abrir nada: um tema por clique da roda
      const wheel = (events) => bar.locator('#theme-switch').evaluate(async (el, list) => {
        for (const [deltaY, wheelDeltaY, wait] of list) {
          el.dispatchEvent(new WheelEvent('wheel', { deltaY, wheelDeltaY, bubbles: true, cancelable: true }));
          await new Promise((r) => setTimeout(r, wait));
        }
      }, events);
      for (const want of [...THEMES.slice(1), THEMES[0]]) {
        await wheel([[100, -120, 110]]);
        await expect(bar.locator('html')).toHaveAttribute('data-theme', want);
      }
      await wheel([[-100, 120, 110]]);
      await expect(bar.locator('html')).toHaveAttribute('data-theme', THEMES.at(-1));
      // touchpad: um gesto de quase 1 s, com inércia, troca uma vez só (mesmo que um dos
      // eventos tenha, por acaso, o valor de um clique de roda)
      await bar.waitForTimeout(250);
      await wheel(Array.from({ length: 45 }, (_, i) => [Math.max(1, 30 - i), i === 20 ? -120 : -3 * Math.max(1, 30 - i) - 1, 16]));
      await expect(bar.locator('html')).toHaveAttribute('data-theme', 'sharingan');
      await expect(bar.locator('#theme-btn')).toHaveAttribute('aria-expanded', 'false');
    }

    // o nome do tema passa pelo status e depois volta o que a Central estava fazendo
    {
      const say = (state) => app.evaluate(({ BrowserWindow }, v) => {
        BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'ULTRON').webContents.send('ultron:voice', v);
      }, state);
      await say('listening');
      await expect(bar.locator('#status')).toHaveText('Ouvindo');
      await openRail(bar);
      await bar.locator('[data-theme-id="sharingan"]').hover();
      await expect(bar.locator('#status')).toHaveText('Sharingan');
      await closeRail(bar);
      await bar.mouse.move(0, 0);
      await expect(bar.locator('#status')).toHaveText('Ouvindo', { timeout: 4000 });
      await say('idle');
      await expect(bar.locator('#status')).toHaveText('Pronto');
    }

    /* ---- as cores: principal + preto + tons vizinhos, sem cor contrastante ---- */
    {
      const far = await bar.evaluate(() => {
        const c = document.createElement('canvas').getContext('2d');
        const hue = (css) => {
          c.fillStyle = '#000'; c.fillStyle = css;
          const v = c.fillStyle;
          const [r, g, b] = v[0] === '#' ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) : v.match(/[\d.]+/g).map(Number);
          const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
          if (d < 40) return null;              // cinza, preto e branco não têm tom
          return (60 * (mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360;
        };
        const out = [];
        for (const t of window.ULTRON_THEMES) {
          const main = hue(t.bar['--primary']);
          const all = [...Object.entries(t.bar), ...Object.entries(t.panel)].map(([k, v]) => [k, v]);
          all.push(['emblem', t.emblem]);
          for (const [k, v] of all) for (const css of v.match(/#[0-9a-f]{3,6}\b|rgba?\([^)]*\)/gi) || []) {
            const h = hue(css);
            if (h == null) continue;
            const d = Math.abs(((h - main + 540) % 360) - 180);
            if (d > 55) out.push(`${t.id} ${k} ${css} (${Math.round(d)}°)`);
          }
        }
        return out;
      });
      expect(far, 'cores longe da principal').toEqual([]);
    }

    /* ---- troca para Dharmachakra ---- */
    await pickTheme(bar, 'dharmachakra');
    await expect(bar.locator('#orb svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    await expect(bar.locator('#orb svg[data-emblem="sharingan"]')).toHaveCount(0);
    await expect(bar.locator('#theme-btn svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    await expect(bar.locator('#theme-btn svg[data-emblem="sharingan"]')).toHaveCount(0);
    expect(await cssVar(bar, '--primary')).toBe('#ffc800');
    expect(await cssVar(bar, '--secondary')).toBe('#ff9d1a');
    // o símbolo da Central fica todo dourado: hexágono e ponto do meio sem o azul
    await expect(bar.locator('#central-btn .core-dot')).toHaveCSS('fill', 'rgb(255, 230, 128)');
    await expect(bar.locator('#central-btn .core-hex')).toHaveCSS('stroke', 'rgb(255, 230, 128)');
    // mesma animação e mesma duração do Sharingan
    expect(await bar.locator('#orb .eye-turn').evaluate((el) => getComputedStyle(el).animationDuration)).toBe('4.5s');
    await expectSpinning(bar);
    /* ---- o leme do tamanho do disco do Sharingan, sem corte e sem encostar em nada ---- */
    {
      const wheelOrb = await emblemPixels(bar, '#orb');
      expectSameSize(discOrb, wheelOrb, 'barra');
      console.log('[medidas] barra', JSON.stringify({ disc: discOrb, wheel: wheelOrb }));
      expect(wheelOrb.top, 'dentro dos 36 px da barra').toBeGreaterThanOrEqual(1);
      expect(wheelOrb.bottom).toBeLessThanOrEqual(35);
      expect(wheelOrb.right, 'longe do nome').toBeLessThan((await rect(bar, '.who .id')).left - 4);
      const wheelBtn = await emblemPixels(bar, '#theme-btn .theme-emblem');
      expectSameSize(discBtn, wheelBtn, 'botão Tema');
    }
    // o vidro e o texto não mudam com o tema; só os acentos
    await expectNeutralGlass(bar);
    await expectButtonAccents(bar, 'dharmachakra');
    await shoot(bar, 'dharmachakra');
    await openRail(bar);
    await expectRail(bar, 'dharmachakra');
    await closeRail(bar);

    /* ---- os dois temas novos: verde e roxo ---- */
    for (const [id, primary, dot, dur] of [['mangekyo', '#1fe077', 'rgb(155, 255, 94)', '4.5s'], ['rinnegan', '#a855ff', 'rgb(234, 123, 255)', '4.5s']]) {
      await pickTheme(bar, id);
      await expect(bar.locator(`#orb svg[data-emblem="${id}"]`)).toHaveCount(1);
      // um olho só: as camadas do tema anterior não ficam para trás
      await expect(bar.locator('#orb svg[data-emblem]')).toHaveCount(1);
      await expect(bar.locator('#orb .eye-turn')).toHaveCount(1);
      expect(await cssVar(bar, '--primary')).toBe(primary);
      await expect(bar.locator('#central-btn .core-dot')).toHaveCSS('fill', dot);
      expect(await bar.locator('#orb .eye-turn').evaluate((el) => getComputedStyle(el).animationDuration)).toBe(dur);
      await expectSpinning(bar);
      // o olho do tamanho do disco do Sharingan
      expectSameSize(discOrb, await emblemPixels(bar, '#orb'), id);
      await expectNeutralGlass(bar);
      await expectButtonAccents(bar, id);
      await shoot(bar, id);
      await openRail(bar);
      await expectRail(bar, id);
      await closeRail(bar);
    }
    await pickTheme(bar, 'dharmachakra');

    // o Painel aberto agora também pega o tema (imagem e cores do cabeçalho)
    const [dash] = await Promise.all([app.waitForEvent('window'), bar.locator('#dash-btn').click()]);
    await expect(dash).toHaveTitle('ULTRON · Painel');
    await expect(dash.locator('html')).toHaveAttribute('data-theme', 'dharmachakra');
    await expect(dash.locator('.eye svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    const wheelDash = await emblemPixels(dash, '.eye');
    const close = {};
    for (const id of THEMES) close[id] = await shootEmblem(dash, id);
    // a borda do olho inteira: as lâminas do Sharingan param antes dela, as manoplas do leme também
    expectBorderIntact(close.sharingan, 'sharingan', [14, 14.3, 14.6, 15.3]);
    expectBorderIntact(close.dharmachakra, 'dharmachakra', [14.7, 15, 15.3]);
    expectBorderIntact(close.mangekyo, 'mangekyo', [14, 14.3, 14.6, 15.3]);
    expectBorderIntact(close.rinnegan, 'rinnegan', [14.2, 14.6, 15.3]);
    // nenhum risco branco solto no olho (o Sharingan tinha um)
    for (const id of ['sharingan', 'mangekyo', 'rinnegan']) expect(whitePixels(close[id]), `${id}: pontos brancos`).toBe(0);
    await shootEmblemsSideBySide(dash);
    // o Cofre (mesmo cabeçalho do Painel) com a roda
    {
      const [vault] = await Promise.all([app.waitForEvent('window'), bar.locator('#vault-btn').click()]);
      await expect(vault).toHaveTitle('ULTRON · Cofre');
      await expect(vault.locator('.eye svg[data-emblem="dharmachakra"]')).toHaveCount(1);
      const wheelVault = await emblemPixels(vault, '.eye');
      const head = await rect(vault, 'header.top');
      expect(wheelVault.top, 'olho inteiro no cabeçalho do Cofre').toBeGreaterThan(head.top);
      expect(wheelVault.bottom).toBeLessThan(head.bottom);
      expect(wheelVault.right, 'longe do nome').toBeLessThan((await rect(vault, '.brand-id')).left);
      expectSameSize(wheelDash, wheelVault, 'Cofre');
      await vault.locator('#close').click({ noWaitAfter: true }).catch(() => {});
      await expect(bar.locator('#vault-btn')).toHaveAttribute('aria-pressed', 'false');
    }
    // troca ao vivo chega ao Painel, em todos os temas
    for (const id of ['mangekyo', 'rinnegan']) {
      await pickTheme(bar, id);
      await expect(dash.locator('html')).toHaveAttribute('data-theme', id);
      await expect(dash.locator(`.eye svg[data-emblem="${id}"]`)).toHaveCount(1);
    }
    await pickTheme(bar, 'sharingan');
    await expect(dash.locator('html')).toHaveAttribute('data-theme', 'sharingan');
    await expect(dash.locator('.eye svg[data-emblem="sharingan"]')).toHaveCount(1);
    {
      expectSameSize(await emblemPixels(dash, '.eye'), wheelDash, 'Painel');
      const head = await rect(dash, 'header.top');
      expect(wheelDash.top, 'olho inteiro no cabeçalho do Painel').toBeGreaterThan(head.top);
      expect(wheelDash.bottom).toBeLessThan(head.bottom);
      expect(wheelDash.right, 'longe do nome').toBeLessThan((await rect(dash, '.brand-id')).left);
    }
    await expect(bar.locator('#theme-btn svg[data-emblem="sharingan"]')).toHaveCount(1);
    // (na primeira abertura o Painel mostra as configurações por cima; fecha a janela direto)
    await dash.close();
    await expect(bar.locator('#dash-btn')).toHaveAttribute('aria-pressed', 'false');

    /* ---- persiste depois de reiniciar ---- */
    await pickTheme(bar, 'dharmachakra');
    await app.close();
    expect(JSON.parse(fs.readFileSync(path.join(userData, 'prefs.json'), 'utf8')).theme).toBe('dharmachakra');

    app = await launch();
    bar = await app.firstWindow();
    await expect(bar.locator('#central-btn')).toBeVisible();
    await expect(bar.locator('html')).toHaveAttribute('data-theme', 'dharmachakra');
    await expect(bar.locator('#orb svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    await expect(bar.locator('#theme-btn svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    expect(await cssVar(bar, '--primary')).toBe('#ffc800');
    await expectSpinning(bar);

    // e volta ao Sharingan, também salvo
    await pickTheme(bar, 'sharingan');
    await app.close();
    app = await launch();
    bar = await app.firstWindow();
    await expect(bar.locator('html')).toHaveAttribute('data-theme', 'sharingan');
    await expect(bar.locator('#orb svg[data-emblem="sharingan"]')).toHaveCount(1);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
