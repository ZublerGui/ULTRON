// Layout da barra (Tema e Cofre à esquerda do símbolo da Central, símbolo no centro
// exato), vidro neutro com os acentos do tema e seletor de temas, no executável
// empacotado (dist/win-unpacked/ULTRON.exe). Pasta de dados isolada
// (--user-data-dir) e a entrada de inicialização do Windows salva antes e
// restaurada depois, como em packaged.spec.js.
//
// Screenshots da barra em cada tema, sobre um wallpaper claro e um escuro (a barra
// é vidro), e um close de cada emblema ampliado vão para screenshots/ na raiz do projeto (ignorada pelo git) ou para a
// pasta em ULTRON_SHOTS.
const { test, expect, _electron: electron } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const EXE = path.join(__dirname, '..', 'dist', 'win-unpacked', 'ULTRON.exe');
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const SHOTS = process.env.ULTRON_SHOTS || path.join(__dirname, '..', 'screenshots');

// Acentos de cada tema (themes.js) que precisam aparecer dentro dos botões.
const ACCENTS = {
  sharingan: { icon: 'rgb(255, 77, 87)', border: 'rgba(255, 42, 54, 0.5)', hover: 'rgb(255, 122, 26)', onIcon: 'rgb(255, 255, 255)' },
  dharmachakra: { icon: 'rgb(255, 210, 61)', border: 'rgba(255, 200, 0, 0.5)', hover: 'rgb(77, 138, 245)', onIcon: 'rgb(255, 210, 61)' }
};
const BUTTONS = ['#theme-btn', '#vault-btn', '#wall-btn', '#dash-btn'];

function readRunEntry() {
  try {
    const out = execFileSync('reg', ['query', RUN_KEY, '/v', 'ULTRON'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const m = out.match(/ULTRON\s+REG_SZ\s+(.*)/);
    return m ? m[1].trim() : null;
  } catch { return null; }
}

function restoreRunEntry(value) {
  if (value === null) {
    try { execFileSync('reg', ['delete', RUN_KEY, '/v', 'ULTRON', '/f'], { stdio: 'ignore' }); } catch {}
  } else {
    execFileSync('reg', ['add', RUN_KEY, '/v', 'ULTRON', '/t', 'REG_SZ', '/d', value, '/f'], { stdio: 'ignore' });
  }
}

const cssVar = (page, name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

// A parte "emblem-spin" da imagem está girando: animação eye-spin rodando e o
// ângulo muda entre duas leituras.
async function expectSpinning(page) {
  const anim = await page.evaluate(() => {
    const el = document.querySelector('#orb .emblem-spin');
    return el ? el.getAnimations().map((a) => ({ name: a.animationName, state: a.playState })) : null;
  });
  expect(anim).toContainEqual({ name: 'eye-spin', state: 'running' });
  const angle = () => page.evaluate(() => getComputedStyle(document.querySelector('#orb .emblem-spin')).transform);
  const a = await angle();
  await page.waitForTimeout(700);
  const b = await angle();
  expect(a).not.toBe(b);
}

async function pickTheme(bar, id) {
  await bar.locator('#theme-btn').click();
  await expect(bar.locator('#theme-menu')).toBeVisible();
  await bar.locator(`#theme-menu [data-theme-id="${id}"]`).click();
  await expect(bar.locator('#theme-menu')).toBeHidden();
  await expect(bar.locator('html')).toHaveAttribute('data-theme', id);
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
  // sem anel de foco (o Esc do seletor devolve o foco ao botão Tema)
  await bar.evaluate(() => document.activeElement && document.activeElement.blur());
  await bar.waitForTimeout(400);       // termina transições de hover/menu
  fs.mkdirSync(SHOTS, { recursive: true });
  const cmd = await bar.locator('.cmd').boundingBox();
  for (const [wall, bg] of Object.entries(WALLPAPERS)) {
    await backdrop(bar, bg);
    await bar.screenshot({ path: path.join(SHOTS, `barra-${name}-${wall}.png`) });
    // zoom dos dois lados: imagem, nome, Wallpaper, Cofre e o símbolo da Central;
    // o símbolo, Painel, Tema e as informações adicionais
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
    await btn.hover();
    await expect(btn).toHaveCSS('border-top-color', want.hover);
  }
  await bar.mouse.move(0, 0);
  // ligado: o seletor de temas aberto deixa o botão Tema no estado ativo do tema
  await bar.locator('#theme-btn').click();
  await expect(bar.locator('#theme-btn')).toHaveAttribute('aria-expanded', 'true');
  await expectThemeButtonEmblem(bar, theme);
  const onBg = await bar.locator('#theme-btn').evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(onBg).toContain('linear-gradient');
  await bar.keyboard.press('Escape');
  await expect(bar.locator('#theme-menu')).toBeHidden();
  // ícone de linha no estado ligado (Painel marcado à força só para ler a cor)
  await bar.locator('#dash-btn').evaluate((el) => el.setAttribute('aria-pressed', 'true'));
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

// Seletor aberto: cada pastilha mostra o emblema do próprio tema (o mesmo SVG da
// imagem ao lado do nome, só ele, parado e inteiro dentro da pastilha) e o nome ao
// lado; nada de bolinha de cor. O destaque fica só na pastilha do tema ativo.
async function expectMenuEmblems(bar, active) {
  const items = bar.locator('#theme-menu .theme-item');
  await expect(items).toHaveCount(2);
  // mede depois da animação de entrada (o deslize deixa resíduos de subpixel nas medidas)
  await bar.locator('#theme-menu').evaluate((m) => Promise.all(m.getAnimations().map((a) => a.finished)));
  for (const id of ['sharingan', 'dharmachakra']) {
    const item = bar.locator(`#theme-menu [data-theme-id="${id}"]`);
    await expect(item.locator('svg')).toHaveCount(1);
    await expect(item.locator(`.theme-item-emblem svg[data-emblem="${id}"]`)).toBeVisible();
    await expect(item.locator('.swatch')).toHaveCount(0);
    await expect(item).toHaveAttribute('aria-checked', String(id === active));
    const info = await item.evaluate((it) => {
      const e = it.querySelector('.theme-item-emblem');
      const r = e.getBoundingClientRect();
      const ir = it.getBoundingClientRect();
      const label = it.querySelector('span:last-child').getBoundingClientRect();
      return {
        w: r.width, h: r.height,
        inside: r.top >= ir.top && r.bottom <= ir.bottom && r.left >= ir.left,
        beforeLabel: r.right <= label.left,
        html: e.innerHTML.trim(),
        anims: e.getAnimations({ subtree: true }).length
      };
    });
    expect(info.w).toBe(15);
    expect(info.h).toBe(15);
    expect(info.inside).toBe(true);
    expect(info.beforeLabel, 'emblema à esquerda do nome').toBe(true);
    expect(info.anims, 'o emblema da pastilha fica parado').toBe(0);
    // o mesmo desenho do tema (themes.js)
    const want = await bar.evaluate((t) => {
      const box = document.createElement('div');
      box.innerHTML = window.ULTRON_THEMES.find((x) => x.id === t).emblem;
      return box.innerHTML.trim();
    }, id);
    expect(info.html).toBe(want);
  }
  const bg = (id) => bar.locator(`#theme-menu [data-theme-id="${id}"]`).evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(await bg(active)).toContain('linear-gradient');
  expect(await bg(active === 'sharingan' ? 'dharmachakra' : 'sharingan')).toBe('none');
}

// Close do emblema ampliado (320 px), no Painel (a barra só tem 36 px de altura),
// parado e sobre fundo escuro. Margem de 30 px: as alças do Dharmachakra passam
// ~20 px da caixa do svg.
async function shootEmblem(page, theme) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate((id) => {
    const t = window.ULTRON_THEMES.find((x) => x.id === id);
    const box = document.createElement('div');
    box.id = 'emblem-close';
    Object.assign(box.style, { position: 'fixed', left: '0', top: '0', width: '380px', height: '380px', padding: '30px', boxSizing: 'border-box', background: '#111', zIndex: '9999' });
    box.innerHTML = t.emblem;
    // popover: camada superior, por cima do diálogo de configurações do Painel
    box.popover = 'manual';
    Object.assign(box.style, { margin: '0', border: '0', inset: '0 auto auto 0' });
    document.body.append(box);
    box.showPopover();
  }, theme);
  await page.locator('#emblem-close').screenshot({ path: path.join(SHOTS, `emblema-${theme}-ampliado.png`), animations: 'disabled' });
  await page.evaluate(() => document.getElementById('emblem-close').remove());
}

// Pixels de um PNG 8 bits RGB ou RGBA (screenshot do Chromium), sempre em RGBA.
function decodePng(buf) {
  let p = 8, w, h, type;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; }
    if (kind === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  if (type !== 6 && type !== 2) throw new Error(`PNG de tipo ${type} não suportado`);
  const bpp = type === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      let v = raw[row + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[y * stride + x] = v & 255;
    }
  }
  if (bpp === 4) return { w, h, px };
  const rgba = Buffer.alloc(w * h * 4, 255);
  for (let i = 0; i < w * h; i++) px.copy(rgba, i * 4, i * 3, i * 3 + 3);
  return { w, h, px: rgba };
}

// Caixa (em px CSS da página) dos pixels do emblema em `sel`, desenhado no lugar
// (mesmos ancestrais, então um corte apareceria aqui), parado no ângulo 0, sem o
// brilho e com o resto da janela escondido. `opaque`: tudo que aparece; `yellow`:
// só o amarelo da roda (o contorno preto quase some no vidro escuro).
async function emblemPixels(page, sel) {
  const MARGIN = 12;
  const box = await page.locator(sel).evaluate((el, m) => {
    document.body.style.visibility = 'hidden';
    // o fundo escurecido de um diálogo aberto (configurações do Painel) não é do body
    const sheet = document.styleSheets[0];
    sheet.insertRule('::backdrop { background: none !important; backdrop-filter: none !important; }', sheet.cssRules.length);
    el.style.visibility = 'visible';
    el.style.filter = 'none';
    el.style.animation = 'none';
    for (const s of el.querySelectorAll('.emblem-spin, .eye-pupil')) s.style.animation = 'none';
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
    for (const n of [el, ...el.querySelectorAll('.emblem-spin, .eye-pupil')]) {
      n.style.removeProperty('visibility');
      n.style.removeProperty('filter');
      n.style.removeProperty('animation');
    }
  });
  const { w, h } = black;
  const measure = (keep) => {
    let l = w, r = -1, t = h, b = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, B = black.px, W = white.px;
      const alpha = 255 - ((W[i] - B[i]) + (W[i + 1] - B[i + 1]) + (W[i + 2] - B[i + 2])) / 3;
      // cor sem o fundo (sobre preto ela vem multiplicada pelo alfa)
      const un = (v) => (alpha > 0 ? (v * 255) / alpha : 0);
      if (alpha >= 128 && keep(un(B[i]), un(B[i + 1]), un(B[i + 2]))) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    }
    if (r < 0) return null;
    const k = (v) => v / dpr;
    return {
      width: k(r - l + 1), height: k(b - t + 1),
      left: box.x + k(l), top: box.y + k(t), right: box.x + k(r + 1), bottom: box.y + k(b + 1),
      // encostou na borda do recorte: o desenho pode continuar além dele
      touchesEdge: l === 0 || t === 0 || r === w - 1 || b === h - 1
    };
  };
  return {
    size: box.size,
    opaque: measure(() => true),
    yellow: measure((r, g, b) => r > 170 && g > 140 && b < 110)
  };
}

// A roda do Dharmachakra aparece do tamanho do disco do Sharingan (o mesmo
// container): a parte amarela vai de 1,05x a 1,15x do disco, inteira (sem corte).
function expectWheelMatchesDisc(disc, wheel, where) {
  expect(wheel.size, `${where}: mesmo container`).toBe(disc.size);
  expect(disc.opaque.touchesEdge || wheel.opaque.touchesEdge, `${where}: emblema cortado no recorte`).toBe(false);
  const ratio = (wheel.yellow.width + wheel.yellow.height) / (disc.opaque.width + disc.opaque.height);
  expect(ratio, `${where}: roda ${wheel.yellow.width}x${wheel.yellow.height} px, disco ${disc.opaque.width}x${disc.opaque.height} px`).toBeGreaterThanOrEqual(1.05);
  expect(ratio, where).toBeLessThanOrEqual(1.15);
  // sem corte: as alças passam do container (overflow visível), nada parou nele
  expect(wheel.opaque.width, `${where}: alças cortadas no container`).toBeGreaterThan(wheel.size * 1.05);
  expect(wheel.opaque.height, `${where}: alças cortadas no container`).toBeGreaterThan(wheel.size * 1.05);
}

// Os dois emblemas ampliados lado a lado (320 px cada, mesmo container), parados,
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

test('Wallpaper e Cofre perto do nome, Painel e Tema perto da hora, símbolo da Central no centro, vidro com acentos do tema, botão Tema com o emblema, temas trocam, giram e ficam salvos', async () => {
  expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);

  const savedRun = readRunEntry();
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-theme-e2e-'));
  const launch = () => electron.launch({ executablePath: EXE, args: [`--user-data-dir=${userData}`] });
  let app = await launch();

  try {
    let bar = await app.firstWindow();
    await expect(bar.locator('#central-btn')).toBeVisible();

    /* ---- ordem: [imagem ULTRON] [Wallpaper][Cofre] ... (símbolo) ... [Painel][Tema] [hora SEG, 21 DEZ] ---- */
    expect(await bar.locator('.side-l .dash-btn').evaluateAll((els) => els.map((e) => e.id))).toEqual(['wall-btn', 'vault-btn']);
    expect(await bar.locator('.side-r .dash-btn').evaluateAll((els) => els.map((e) => e.id))).toEqual(['dash-btn', 'theme-btn']);
    // CPU e RAM saíram da barra (continuam no Painel)
    await expect(bar.locator('#cpu, #ram, .meter')).toHaveCount(0);
    const measureLayout = async () => {
      const name = await rect(bar, '.who .id strong');
      const status = await rect(bar, '#status');
      const wall = await rect(bar, '#wall-btn');
      const cofre = await rect(bar, '#vault-btn');
      const cmd = await rect(bar, '#central-btn');
      const painel = await rect(bar, '#dash-btn');
      const tema = await rect(bar, '#theme-btn');
      const time = await rect(bar, '#time');
      return { name, status, wall, cofre, cmd, painel, tema, time, left: wall.left - name.right, right: time.left - tema.right };
    };
    {
      const m = await measureLayout();
      // a mesma distância dos dois lados: nome -> Wallpaper e Tema -> hora
      expect(m.left, 'nome ULTRON -> Wallpaper').toBeGreaterThan(20);
      expect(m.left).toBeLessThan(40);
      expect(Math.abs(m.left - m.right), `distâncias ${m.left} x ${m.right}`).toBeLessThan(1.5);
      // botões de cada par juntos
      expect(m.cofre.left - m.wall.right).toBeGreaterThan(0);
      expect(m.cofre.left - m.wall.right).toBeLessThan(12);
      expect(m.tema.left - m.painel.right).toBeGreaterThan(0);
      expect(m.tema.left - m.painel.right).toBeLessThan(12);
      // o símbolo continua sozinho no meio
      expect(m.cofre.right).toBeLessThan(m.cmd.left);
      expect(m.cmd.right).toBeLessThan(m.painel.left);
      // o status não passa do Wallpaper
      expect(m.status.right).toBeLessThan(m.wall.left);
      console.log('[medidas] distâncias', JSON.stringify({ left: m.left, right: m.right }));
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

    /* ---- Tema e Cofre: ícone + texto, mesmo estilo do Painel ---- */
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
    expect(await style('#vault-btn')).toEqual(await style('#dash-btn'));
    expect(await style('#theme-btn')).toEqual(await style('#dash-btn'));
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
    for (const width of [1366, 1536, 1920, 2560]) {
      await emulateWidth(app, width);
      await expect.poll(() => bar.evaluate(() => innerWidth)).toBe(width);
      await bar.waitForTimeout(150);
      const barBox = await rect(bar, '.bar');
      const cmd = await rect(bar, '#central-btn');
      const center = (cmd.left + cmd.right) / 2;
      expect(Math.abs(center - (barBox.left + barBox.right) / 2), `centro em ${width}px`).toBeLessThan(3);
      expect(cmd.width, `largura do símbolo em ${width}px`).toBeLessThanOrEqual(32);
      // nada se sobrepõe, as distâncias não mudam e nada sai da tela
      expect((await rect(bar, '#vault-btn')).right).toBeLessThan(cmd.left);
      expect((await rect(bar, '#dash-btn')).left).toBeGreaterThan(cmd.right);
      {
        const m = await measureLayout();
        expect(Math.abs(m.left - m.right), `distâncias em ${width}px`).toBeLessThan(1.5);
      }
      expect((await rect(bar, '#orb')).left).toBeGreaterThanOrEqual(0);
      expect((await rect(bar, '.clock')).right).toBeLessThanOrEqual(width);
    }
    await emulateWidth(app, 0);

    /* ---- tema padrão: Sharingan ---- */
    await expect(bar.locator('html')).toHaveAttribute('data-theme', 'sharingan');
    await expect(bar.locator('#orb svg[data-emblem="sharingan"]')).toHaveCount(1);
    // a imagem do dono vetorizada: disco e pupila vermelhos parados, o caminho
    // preto (lâminas e anéis) girando
    expect(await bar.locator('#orb svg[data-emblem="sharingan"]').evaluate((svg) => ({
      circles: [...svg.querySelectorAll(':scope > circle')].map((c) => [c.getAttribute('r'), c.getAttribute('fill')]),
      spin: [...svg.querySelectorAll('.emblem-spin > *')].map((e) => [e.tagName, e.getAttribute('fill')])
    }))).toEqual({ circles: [['15.5', '#fd0102'], ['3.15', '#fd0102']], spin: [['path', '#000']] });
    expect(await cssVar(bar, '--primary')).toBe('#ff2a36');
    expect(await cssVar(bar, '--secondary')).toBe('#ff7a1a');
    await expectSpinning(bar);
    const discOrb = await emblemPixels(bar, '#orb');
    const discBtn = await emblemPixels(bar, '#theme-btn .theme-emblem');
    await expectNeutralGlass(bar);
    await expectButtonAccents(bar, 'sharingan');
    await shoot(bar, 'sharingan');

    // o menu lista os dois temas, com o atual marcado
    await bar.locator('#theme-btn').click();
    await expect(bar.locator('#theme-menu .theme-item')).toHaveText(['Sharingan', 'Dharmachakra']);
    await expect(bar.locator('#theme-menu [data-theme-id="sharingan"]')).toHaveAttribute('aria-checked', 'true');
    await expectMenuEmblems(bar, 'sharingan');
    // o seletor sai à esquerda de Painel/Tema, sem cobrir o Painel nem o símbolo da Central
    {
      const menu = await rect(bar, '#theme-menu');
      expect(menu.right).toBeLessThanOrEqual((await rect(bar, '#dash-btn')).left);
      expect(menu.left).toBeGreaterThan((await rect(bar, '#central-btn')).right);
      expect(menu.top).toBeGreaterThanOrEqual(0);
      expect(menu.bottom).toBeLessThanOrEqual(36);
    }
    await bar.waitForTimeout(250);
    await backdrop(bar, WALLPAPERS.escuro);
    const cmdBox = await bar.locator('.cmd').boundingBox();
    const barW = await bar.evaluate(() => innerWidth);
    await bar.screenshot({ path: path.join(SHOTS, 'barra-seletor-de-temas.png'), clip: { x: cmdBox.x - 60, y: 0, width: barW - cmdBox.x + 60, height: 36 } });
    await backdrop(bar, null);
    await bar.keyboard.press('Escape');
    await expect(bar.locator('#theme-menu')).toBeHidden();

    /* ---- troca para Dharmachakra ---- */
    await pickTheme(bar, 'dharmachakra');
    await expect(bar.locator('#orb svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    await expect(bar.locator('#orb svg[data-emblem="sharingan"]')).toHaveCount(0);
    await expect(bar.locator('#theme-btn svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    await expect(bar.locator('#theme-btn svg[data-emblem="sharingan"]')).toHaveCount(0);
    expect(await cssVar(bar, '--primary')).toBe('#ffc800');
    expect(await cssVar(bar, '--secondary')).toBe('#1f63e0');
    // mesma animação e mesma duração do Sharingan
    expect(await bar.locator('#orb .emblem-spin').evaluate((el) => getComputedStyle(el).animationDuration)).toBe('4.5s');
    await expectSpinning(bar);
    /* ---- a roda do mesmo tamanho do disco do Sharingan, sem corte e sem encostar em nada ---- */
    {
      const wheelOrb = await emblemPixels(bar, '#orb');
      expectWheelMatchesDisc(discOrb, wheelOrb, 'barra');
      console.log('[medidas] barra', JSON.stringify({ disc: discOrb, wheel: wheelOrb }));
      expect(wheelOrb.opaque.top, 'alça dentro dos 36 px da barra').toBeGreaterThanOrEqual(1);
      expect(wheelOrb.opaque.bottom).toBeLessThanOrEqual(35);
      expect(wheelOrb.opaque.left).toBeGreaterThanOrEqual(1);
      expect(wheelOrb.opaque.right, 'alça longe do nome').toBeLessThan((await rect(bar, '.who .id')).left - 4);
      const wheelBtn = await emblemPixels(bar, '#theme-btn .theme-emblem');
      expectWheelMatchesDisc(discBtn, wheelBtn, 'botão Tema');
      console.log('[medidas] botão Tema', JSON.stringify({ disc: discBtn, wheel: wheelBtn }));
      const btn = await rect(bar, '#theme-btn');
      const text = (await rect(bar, '#theme-btn > span:last-child')).left;
      expect(wheelBtn.opaque.left, 'alça dentro do botão Tema').toBeGreaterThan(btn.left + 1);
      expect(wheelBtn.opaque.top).toBeGreaterThan(btn.top + 1);
      expect(wheelBtn.opaque.bottom).toBeLessThan(btn.bottom - 1);
      expect(wheelBtn.opaque.right, 'alça longe do texto "Tema"').toBeLessThan(text - 2);
    }
    // o vidro e o texto não mudam com o tema; só os acentos
    await expectNeutralGlass(bar);
    await expectButtonAccents(bar, 'dharmachakra');
    await shoot(bar, 'dharmachakra');
    // o seletor com o Dharmachakra ativo: os mesmos emblemas, destaque na outra pastilha
    await bar.locator('#theme-btn').click();
    await expectMenuEmblems(bar, 'dharmachakra');
    // as duas pastilhas abertas: a roda do mesmo tamanho do disco, inteira e longe do nome
    {
      const pill = (id) => `#theme-menu [data-theme-id="${id}"]`;
      const disc = await emblemPixels(bar, `${pill('sharingan')} .theme-item-emblem`);
      const wheel = await emblemPixels(bar, `${pill('dharmachakra')} .theme-item-emblem`);
      expectWheelMatchesDisc(disc, wheel, 'seletor');
      const item = await rect(bar, pill('dharmachakra'));
      expect(wheel.opaque.left, 'alça dentro da pastilha').toBeGreaterThan(item.left + 1);
      expect(wheel.opaque.top).toBeGreaterThan(item.top + 1);
      expect(wheel.opaque.bottom).toBeLessThan(item.bottom - 1);
      expect(wheel.opaque.right, 'alça longe do nome').toBeLessThan((await rect(bar, `${pill('dharmachakra')} span:last-child`)).left - 2);
      console.log('[medidas] seletor', JSON.stringify({ disc, wheel }));
    }
    await bar.waitForTimeout(250);
    await backdrop(bar, WALLPAPERS.escuro);
    {
      const box = await bar.locator('.cmd').boundingBox();
      const w = await bar.evaluate(() => innerWidth);
      await bar.screenshot({ path: path.join(SHOTS, 'barra-seletor-de-temas-dharmachakra.png'), clip: { x: box.x - 60, y: 0, width: w - box.x + 60, height: 36 } });
    }
    await backdrop(bar, null);
    await bar.keyboard.press('Escape');
    await expect(bar.locator('#theme-menu')).toBeHidden();

    // o Painel aberto agora também pega o tema (imagem e cores do cabeçalho)
    const [dash] = await Promise.all([app.waitForEvent('window'), bar.locator('#dash-btn').click()]);
    await expect(dash).toHaveTitle('ULTRON · Painel');
    await expect(dash.locator('html')).toHaveAttribute('data-theme', 'dharmachakra');
    await expect(dash.locator('.eye svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    const wheelDash = await emblemPixels(dash, '.eye');
    await shootEmblem(dash, 'dharmachakra');
    await shootEmblem(dash, 'sharingan');
    await shootEmblemsSideBySide(dash);
    // o Cofre (mesmo cabeçalho do Painel) com a roda
    {
      const [vault] = await Promise.all([app.waitForEvent('window'), bar.locator('#vault-btn').click()]);
      await expect(vault).toHaveTitle('ULTRON · Cofre');
      await expect(vault.locator('.eye svg[data-emblem="dharmachakra"]')).toHaveCount(1);
      const wheelVault = await emblemPixels(vault, '.eye');
      const head = await rect(vault, 'header.top');
      expect(wheelVault.opaque.top, 'roda inteira no cabeçalho do Cofre').toBeGreaterThan(head.top);
      expect(wheelVault.opaque.bottom).toBeLessThan(head.bottom);
      expect(wheelVault.opaque.left).toBeGreaterThan(head.left);
      expect(wheelVault.opaque.right, 'alça longe do nome').toBeLessThan((await rect(vault, '.brand-id')).left);
      expect(wheelVault.size).toBe(wheelDash.size);
      expect(Math.abs(wheelVault.yellow.width - wheelDash.yellow.width)).toBeLessThanOrEqual(1);
      console.log('[medidas] Cofre', JSON.stringify({ wheel: wheelVault }));
      await vault.locator('#close').click({ noWaitAfter: true }).catch(() => {});
      await expect(bar.locator('#vault-btn')).toHaveAttribute('aria-pressed', 'false');
    }
    // troca ao vivo chega ao Painel
    await pickTheme(bar, 'sharingan');
    await expect(dash.locator('html')).toHaveAttribute('data-theme', 'sharingan');
    await expect(dash.locator('.eye svg[data-emblem="sharingan"]')).toHaveCount(1);
    {
      const discDash = await emblemPixels(dash, '.eye');
      expectWheelMatchesDisc(discDash, wheelDash, 'Painel');
      console.log('[medidas] Painel', JSON.stringify({ disc: discDash, wheel: wheelDash }));
    }
    {
      const head = await rect(dash, 'header.top');
      expect(wheelDash.opaque.top, 'roda inteira no cabeçalho do Painel').toBeGreaterThan(head.top);
      expect(wheelDash.opaque.bottom).toBeLessThan(head.bottom);
      expect(wheelDash.opaque.right, 'alça longe do nome').toBeLessThan((await rect(dash, '.brand-id')).left);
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
    restoreRunEntry(savedRun);
    fs.rmSync(userData, { recursive: true, force: true });
  }
});
