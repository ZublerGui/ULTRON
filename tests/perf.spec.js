// Consumo: a barra fica aberta o dia todo, então parada ela não pode gastar quase nada.
//
// As versões até a 0.3.17 animavam um pedaço dentro do SVG do olho e um "filter": a página se
// redesenhava a cada quadro, usando quase um núcleo da CPU, e a memória subia até ~1,2 GB.
// Aqui: toda animação sem fim mexe só em transform/opacity de um elemento HTML (a placa de
// vídeo faz sozinha), a página fica parada enquanto elas rodam, e a memória não sobe.
//
// Mede contagens, não porcentagem de CPU, para não depender do que mais o PC está fazendo.
// (O consumo da Central é conferido em tests/central.spec.js.)
const { test, expect, _electron: electron } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { endlessAnimations, pageWork } = require('./perf');

const ROOT = path.join(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'ULTRON.exe');
const DEV = !!process.env.ULTRON_DEV;

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

test('barra, Painel e Cofre parados: só a placa de vídeo anima e a memória não sobe', async () => {
  if (!DEV) expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-e2e-perf-'));
  const args = ['--ultron-hidden', `--user-data-dir=${data}`];
  const app = DEV
    ? await electron.launch({ args: ['.', ...args], cwd: ROOT })
    : await electron.launch({ executablePath: EXE, args });
  const memory = () => app.evaluate(({ app, BrowserWindow }) => {
    const pid = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'ULTRON').webContents.getOSProcessId();
    return app.getAppMetrics().find((m) => m.pid === pid).memory.privateBytes / 1024;
  });
  try {
    const bar = await app.firstWindow();
    await expect(bar.locator('#orb .eye-turn')).toHaveCount(1);
    await bar.waitForTimeout(2500);                  // partida

    for (const id of await bar.evaluate(() => window.ULTRON_THEMES.map((t) => t.id))) {
      await bar.evaluate((t) => window.ULTRON_THEME.set(t), id);
      await expect(bar.locator(`#orb svg[data-emblem="${id}"]`)).toHaveCount(1);
      const { names, slow } = await endlessAnimations(bar);
      expect(slow, `barra em ${id}: animações que redesenham a página`).toEqual([]);
      expect(names, `barra em ${id}`).toEqual(expect.arrayContaining(['eye-spin', 'eye-glow', 'eye-glow-strong', 'core-spin', 'core-breathe']));
    }

    await bar.waitForTimeout(1500);
    const before = await memory();
    const work = await pageWork(bar, 5000);
    const after = await memory();
    console.log('[consumo] barra em 5 s:', JSON.stringify(work), `memória ${before.toFixed(0)} -> ${after.toFixed(0)} MB`);
    // a 60 quadros por segundo o jeito antigo passaria de 300
    expect(work.styles, 'recálculos de estilo da barra em 5 s').toBeLessThan(40);
    expect(work.layouts, 'layouts da barra em 5 s').toBeLessThan(20);
    expect(after, 'memória da barra (MB)').toBeLessThan(100);
    expect(after - before, 'MB a mais em 5 s').toBeLessThan(6);

    for (const [id, name] of [['dash', 'Painel'], ['vault', 'Cofre']]) {
      const [page] = await Promise.all([app.waitForEvent('window'), bar.locator(`#${id}-btn`).click()]);
      await expect(page.locator('.eye .eye-turn').first()).toBeVisible();
      await page.waitForTimeout(2500);
      const { names, slow } = await endlessAnimations(page);
      expect(slow, `${name}: animações que redesenham a página`).toEqual([]);
      expect(names, name).toContain('eye-spin');
      const w = await pageWork(page, 3000);
      console.log(`[consumo] ${name} em 3 s:`, JSON.stringify(w));
      expect(w.styles, `${name}: recálculos de estilo em 3 s`).toBeLessThan(60);
      await Promise.all([page.waitForEvent('close'), bar.locator(`#${id}-btn`).click()]);
    }
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
