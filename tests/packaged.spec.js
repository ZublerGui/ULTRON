// Abre o ULTRON empacotado (dist/win-unpacked/ULTRON.exe, os mesmos binários do
// instalador e da versão portable) e confere que a barra sobe e responde.
//
// Cuidados para não mexer no ULTRON instalado na máquina:
// - pasta de dados isolada (--user-data-dir): não briga com a trava de instância
//   única nem toca nas configurações reais;
// - modo invisível (--ultron-hidden, hidden.js): nada aparece na tela, e o app não mexe na
//   entrada de início automático, na área útil nem na área de transferência. Este teste confere.
const { test, expect, _electron: electron } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXE = path.join(__dirname, '..', 'dist', 'win-unpacked', 'ULTRON.exe');
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

function readRunEntry() {
  try {
    const out = execFileSync('reg', ['query', RUN_KEY, '/v', 'ULTRON'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    const m = out.match(/ULTRON\s+REG_SZ\s+(.*)/);
    return m ? m[1].trim() : null;
  } catch { return null; }
}

// Área útil da tela, perguntada direto ao Windows (sem depender do app em teste).
function workArea() {
  const get = require('koffi').load('user32.dll').func('bool __stdcall SystemParametersInfoW(uint32 action, uint32 param, _Out_ uint8 *rect, uint32 flags)');
  const rect = Buffer.alloc(16);
  get(0x30, 0, rect, 0);      // SPI_GETWORKAREA
  return [0, 4, 8, 12].map((i) => rect.readInt32LE(i));
}

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

test('o executável empacotado abre a barra e responde', async () => {
  expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);

  const savedRun = readRunEntry();
  const area = workArea();
  expect(area[2], 'área útil lida').toBeGreaterThan(0);
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-e2e-'));
  const app = await electron.launch({ executablePath: EXE, args: ['--ultron-hidden', `--user-data-dir=${userData}`] });

  try {
    expect(await app.evaluate(({ app }) => app.isPackaged)).toBe(true);

    const bar = await app.firstWindow();
    await expect(bar).toHaveTitle('ULTRON');
    await expect(bar.locator('#central-btn')).toBeVisible();
    await expect(bar.locator('#status')).toHaveText('Pronto');

    // informações adicionais: só hora e dia ("SEG, 21 DEZ"); CPU e RAM ficam no Painel
    await expect(bar.locator('#time')).toHaveText(/^\d{2}:\d{2}$/);
    await expect(bar.locator('#date')).toHaveText(/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3}, \d{1,2} [A-ZÇ]{3}$/);
    await expect(bar.locator('#cpu, #ram')).toHaveCount(0);

    // O símbolo do centro abre e fecha a Central (o resto dela: tests/central.spec.js).
    const [hud] = await Promise.all([app.waitForEvent('window'), bar.locator('#central-btn').click()]);
    await expect(hud).toHaveTitle('ULTRON · Central');
    await expect(bar.locator('#central-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(hud.locator('html')).toHaveAttribute('data-intro', 'done', { timeout: 15_000 });

    // Modo invisível, com a barra e a Central abertas: janelas de verdade, mas 100% transparentes;
    // a área útil da tela e o início automático de quem está usando o PC ficam como estavam.
    const seen = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ visible: w.isVisible(), opacity: w.getOpacity() })));
    expect(seen).toEqual([{ visible: true, opacity: 0 }, { visible: true, opacity: 0 }]);
    expect(workArea()).toEqual(area);
    expect(readRunEntry()).toBe(savedRun);

    await hud.locator('#close').click({ noWaitAfter: true }).catch(() => {});
    await expect(bar.locator('#central-btn')).toHaveAttribute('aria-pressed', 'false');

    // A barra tem 36 px e ocupa a largura toda da tela principal.
    const { bounds, screenWidth } = await app.evaluate(({ BrowserWindow, screen }) => ({
      bounds: BrowserWindow.getAllWindows()[0].getBounds(),
      screenWidth: screen.getPrimaryDisplay().bounds.width
    }));
    expect(bounds.height).toBe(36);
    expect(bounds.width).toBe(screenWidth);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
