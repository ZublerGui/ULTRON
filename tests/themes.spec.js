// Botão Cofre na barra e seletor de temas no executável empacotado
// (dist/win-unpacked/ULTRON.exe). Pasta de dados isolada (--user-data-dir) e a
// entrada de inicialização do Windows salva antes e restaurada depois, como em
// packaged.spec.js. Tira um screenshot da barra em cada tema em test-results/.
const { test, expect, _electron: electron } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXE = path.join(__dirname, '..', 'dist', 'win-unpacked', 'ULTRON.exe');
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const SHOTS = path.join(__dirname, '..', 'test-results');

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

const backdrop = (bar, on) => bar.evaluate((show) => {
  const st = document.documentElement.style;
  if (show) st.background = 'linear-gradient(100deg, #24405f 0%, #5a6b7d 35%, #7a5a44 65%, #2e5148 100%)';
  else st.removeProperty('background');
}, on);

async function shoot(bar, name) {
  await bar.mouse.move(0, 0);
  await bar.waitForTimeout(400);       // termina transições de hover/menu
  fs.mkdirSync(SHOTS, { recursive: true });
  // A janela é transparente: sem nada atrás, o print sairia sobre branco. Põe um
  // "papel de parede" de teste atrás do vidro só durante o print.
  await backdrop(bar, true);
  await bar.screenshot({ path: path.join(SHOTS, `barra-${name}.png`) });
  const who = await bar.locator('.who').boundingBox();
  await bar.screenshot({ path: path.join(SHOTS, `barra-${name}-esquerda.png`), clip: { x: 0, y: 0, width: Math.min(who.x + who.width + 380, 900), height: 36 } });
  const sys = await bar.locator('.sys').boundingBox();
  await bar.screenshot({ path: path.join(SHOTS, `barra-${name}-direita.png`), clip: { x: sys.x - 20, y: 0, width: sys.width + 20, height: 36 } });
  await backdrop(bar, false);
}

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

test('botão Cofre com ícone e texto, e temas trocam, giram e ficam salvos', async () => {
  expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);

  const savedRun = readRunEntry();
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-theme-e2e-'));
  const launch = () => electron.launch({ executablePath: EXE, args: [`--user-data-dir=${userData}`] });
  let app = await launch();

  try {
    let bar = await app.firstWindow();
    await expect(bar.locator('#cmd')).toBeVisible();

    /* ---- botão Cofre: junto de Wallpaper e Painel, com ícone + texto ---- */
    const vaultBtn = bar.locator('.sys #vault-btn');
    await expect(vaultBtn).toBeVisible();
    await expect(vaultBtn.locator('svg')).toBeVisible();
    await expect(vaultBtn).toHaveText('Cofre');
    expect(await bar.locator('.who #vault-btn').count()).toBe(0);
    // mesmo tamanho e estilo do Painel
    const style = (sel) => bar.locator(sel).evaluate((el) => {
      const c = getComputedStyle(el);
      return { h: el.getBoundingClientRect().height, radius: c.borderRadius, font: c.font, padding: c.padding, cls: el.className };
    });
    expect(await style('#vault-btn')).toEqual(await style('#dash-btn'));
    // logo depois de Wallpaper e Painel
    const order = await bar.locator('.sys .dash-btn').evaluateAll((els) => els.map((e) => e.id));
    expect(order).toEqual(['wall-btn', 'dash-btn', 'vault-btn']);
    // abre o cofre
    const [vault] = await Promise.all([app.waitForEvent('window'), vaultBtn.click()]);
    await expect(vault).toHaveTitle('ULTRON · Cofre');
    await expect(vaultBtn).toHaveAttribute('aria-pressed', 'true');
    await vault.locator('#close').click({ noWaitAfter: true }).catch(() => {});
    await expect(vaultBtn).toHaveAttribute('aria-pressed', 'false');

    /* ---- botão de tema logo depois do nome ULTRON ---- */
    const name = await bar.locator('.id strong').boundingBox();
    const tbtn = await bar.locator('#theme-btn').boundingBox();
    const gap = tbtn.x - (name.x + name.width);
    expect(gap).toBeGreaterThan(2);
    expect(gap).toBeLessThan(16);

    /* ---- tema padrão: Sharingan ---- */
    await expect(bar.locator('html')).toHaveAttribute('data-theme', 'sharingan');
    await expect(bar.locator('#orb svg[data-emblem="sharingan"]')).toHaveCount(1);
    expect(await cssVar(bar, '--primary')).toBe('#ff2a36');
    expect(await cssVar(bar, '--secondary')).toBe('#ff7a1a');
    await expectSpinning(bar);
    await shoot(bar, 'sharingan');

    // o menu lista os dois temas, com o atual marcado
    await bar.locator('#theme-btn').click();
    await expect(bar.locator('#theme-menu .theme-item')).toHaveText(['Sharingan', 'Dharmachakra']);
    await expect(bar.locator('#theme-menu [data-theme-id="sharingan"]')).toHaveAttribute('aria-checked', 'true');
    await bar.waitForTimeout(250);
    await backdrop(bar, true);
    await bar.screenshot({ path: path.join(SHOTS, 'barra-seletor-de-temas.png'), clip: { x: 0, y: 0, width: 900, height: 36 } });
    await backdrop(bar, false);
    await bar.keyboard.press('Escape');
    await expect(bar.locator('#theme-menu')).toBeHidden();

    /* ---- troca para Dharmachakra ---- */
    await pickTheme(bar, 'dharmachakra');
    await expect(bar.locator('#orb svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    await expect(bar.locator('#orb svg[data-emblem="sharingan"]')).toHaveCount(0);
    expect(await cssVar(bar, '--primary')).toBe('#ffc800');
    expect(await cssVar(bar, '--secondary')).toBe('#1f63e0');
    expect(await cssVar(bar, '--text')).toBe('#121418');
    // mesma animação e mesma duração do Sharingan
    expect(await bar.locator('#orb .emblem-spin').evaluate((el) => getComputedStyle(el).animationDuration)).toBe('4.5s');
    await expectSpinning(bar);
    // texto escuro legível sobre o vidro branco
    expect(await bar.locator('#time').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(18, 20, 24)');
    await shoot(bar, 'dharmachakra');

    // o Painel aberto agora também pega o tema (imagem e cores do cabeçalho)
    const [dash] = await Promise.all([app.waitForEvent('window'), bar.locator('#dash-btn').click()]);
    await expect(dash).toHaveTitle('ULTRON · Painel');
    await expect(dash.locator('html')).toHaveAttribute('data-theme', 'dharmachakra');
    await expect(dash.locator('.eye svg[data-emblem="dharmachakra"]')).toHaveCount(1);
    // troca ao vivo chega ao Painel
    await pickTheme(bar, 'sharingan');
    await expect(dash.locator('html')).toHaveAttribute('data-theme', 'sharingan');
    await expect(dash.locator('.eye svg[data-emblem="sharingan"]')).toHaveCount(1);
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
