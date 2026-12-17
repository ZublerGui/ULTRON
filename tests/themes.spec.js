// Layout da barra (Tema e Cofre à esquerda do campo de comando, campo no centro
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
    // zoom do lado esquerdo: imagem, nome, Tema, Cofre e o começo do campo
    await bar.screenshot({ path: path.join(SHOTS, `barra-${name}-${wall}-esquerda.png`), clip: { x: 0, y: 0, width: cmd.x + 120, height: 36 } });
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
// parado e sobre fundo escuro.
async function shootEmblem(page, theme) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.evaluate((id) => {
    const t = window.ULTRON_THEMES.find((x) => x.id === id);
    const box = document.createElement('div');
    box.id = 'emblem-close';
    Object.assign(box.style, { position: 'fixed', left: '0', top: '0', width: '360px', height: '360px', padding: '20px', boxSizing: 'border-box', background: '#111', zIndex: '9999' });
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

// Vidro neutro: o tema não pinta o fundo nem o texto da barra.
async function expectNeutralGlass(bar) {
  expect(await cssVar(bar, '--smoke-top')).toBe('rgba(20, 22, 26, 0.34)');
  expect(await cssVar(bar, '--smoke-bottom')).toBe('rgba(6, 7, 9, 0.56)');
  await expect(bar.locator('#time')).toHaveCSS('color', 'rgb(245, 248, 251)');
  await expect(bar.locator('#status')).toHaveCSS('color', 'rgba(236, 241, 246, 0.84)');
}

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

test('Tema e Cofre antes do campo centralizado, vidro com acentos do tema, botão Tema com o emblema, temas trocam, giram e ficam salvos', async () => {
  expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);

  const savedRun = readRunEntry();
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-theme-e2e-'));
  const launch = () => electron.launch({ executablePath: EXE, args: [`--user-data-dir=${userData}`] });
  let app = await launch();

  try {
    let bar = await app.firstWindow();
    await expect(bar.locator('#cmd')).toBeVisible();

    /* ---- ordem: [imagem ULTRON] ... [Tema][Cofre][campo] ... [Wallpaper][Painel] CPU RAM relógio ---- */
    expect(await bar.locator('.side-l .dash-btn').evaluateAll((els) => els.map((e) => e.id))).toEqual(['theme-btn', 'vault-btn']);
    expect(await bar.locator('.sys .dash-btn').evaluateAll((els) => els.map((e) => e.id))).toEqual(['wall-btn', 'dash-btn']);
    {
      const who = await rect(bar, '.who .id');
      const tema = await rect(bar, '#theme-btn');
      const cofre = await rect(bar, '#vault-btn');
      const cmd = await rect(bar, '#cmd');
      const wall = await rect(bar, '#wall-btn');
      expect(who.right).toBeLessThan(tema.left);
      expect(tema.right).toBeLessThan(cofre.left);
      expect(cofre.left - tema.right).toBeLessThan(12);
      // Cofre logo antes do campo
      expect(cofre.right).toBeLessThan(cmd.left);
      expect(cmd.left - cofre.right).toBeLessThan(24);
      expect(cmd.right).toBeLessThan(wall.left);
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

    /* ---- campo de comando no centro exato da barra, em várias larguras ---- */
    for (const width of [1366, 1536, 1920, 2560]) {
      await emulateWidth(app, width);
      await expect.poll(() => bar.evaluate(() => innerWidth)).toBe(width);
      await bar.waitForTimeout(150);
      const barBox = await rect(bar, '.bar');
      const cmd = await rect(bar, '#cmd');
      const center = (cmd.left + cmd.right) / 2;
      expect(Math.abs(center - (barBox.left + barBox.right) / 2), `centro em ${width}px`).toBeLessThan(3);
      expect(cmd.width, `largura do campo em ${width}px`).toBeGreaterThan(240);
      expect(cmd.width).toBeLessThanOrEqual(480);
      // nada se sobrepõe e nada sai da tela
      expect((await rect(bar, '#vault-btn')).right).toBeLessThan(cmd.left);
      expect((await rect(bar, '#wall-btn')).left).toBeGreaterThan(cmd.right);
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
    await expectNeutralGlass(bar);
    await expectButtonAccents(bar, 'sharingan');
    await shoot(bar, 'sharingan');

    // o menu lista os dois temas, com o atual marcado
    await bar.locator('#theme-btn').click();
    await expect(bar.locator('#theme-menu .theme-item')).toHaveText(['Sharingan', 'Dharmachakra']);
    await expect(bar.locator('#theme-menu [data-theme-id="sharingan"]')).toHaveAttribute('aria-checked', 'true');
    await expectMenuEmblems(bar, 'sharingan');
    // o seletor sai à esquerda do botão Tema, sem cobrir o Cofre nem o campo
    {
      const menu = await rect(bar, '#theme-menu');
      expect(menu.right).toBeLessThanOrEqual((await rect(bar, '#theme-btn')).left);
      expect(menu.top).toBeGreaterThanOrEqual(0);
      expect(menu.bottom).toBeLessThanOrEqual(36);
    }
    await bar.waitForTimeout(250);
    await backdrop(bar, WALLPAPERS.escuro);
    const cmdBox = await bar.locator('.cmd').boundingBox();
    await bar.screenshot({ path: path.join(SHOTS, 'barra-seletor-de-temas.png'), clip: { x: 0, y: 0, width: cmdBox.x + 120, height: 36 } });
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
    // o vidro e o texto não mudam com o tema; só os acentos
    await expectNeutralGlass(bar);
    await expectButtonAccents(bar, 'dharmachakra');
    await shoot(bar, 'dharmachakra');
    // o seletor com o Dharmachakra ativo: os mesmos emblemas, destaque na outra pastilha
    await bar.locator('#theme-btn').click();
    await expectMenuEmblems(bar, 'dharmachakra');
    await bar.waitForTimeout(250);
    await backdrop(bar, WALLPAPERS.escuro);
    {
      const box = await bar.locator('.cmd').boundingBox();
      await bar.screenshot({ path: path.join(SHOTS, 'barra-seletor-de-temas-dharmachakra.png'), clip: { x: 0, y: 0, width: box.x + 120, height: 36 } });
    }
    await backdrop(bar, null);
    await bar.keyboard.press('Escape');
    await expect(bar.locator('#theme-menu')).toBeHidden();

    // o Painel aberto agora também pega o tema (imagem e cores do cabeçalho)
    const [dash] = await Promise.all([app.waitForEvent('window'), bar.locator('#dash-btn').click()]);
    await expect(dash).toHaveTitle('ULTRON · Painel');
    await expect(dash.locator('html')).toHaveAttribute('data-theme', 'dharmachakra');
    await expect(dash.locator('.eye svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    await shootEmblem(dash, 'dharmachakra');
    await shootEmblem(dash, 'sharingan');
    // troca ao vivo chega ao Painel
    await pickTheme(bar, 'sharingan');
    await expect(dash.locator('html')).toHaveAttribute('data-theme', 'sharingan');
    await expect(dash.locator('.eye svg[data-emblem="sharingan"]')).toHaveCount(1);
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
    await expect(bar.locator('#cmd')).toBeVisible();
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
