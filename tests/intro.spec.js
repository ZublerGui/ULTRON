// Abertura da Central: o olho do tema se abre, trava e a câmera entra pela pupila.
// Confere a fluidez medida quadro a quadro (o worker conta os quadros), as cores de
// cada tema, que o microfone só liga depois, e que dá para pular ou fechar no meio.
//
// Fotos de instantes parados de cada tema vão para screenshots/ (ou ULTRON_SHOTS).
// Roda no executável empacotado; com ULTRON_DEV=1, direto do código.
const { test, expect, _electron: electron } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { decodePng } = require('./png');

const ROOT = path.join(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'ULTRON.exe');
const SHOTS = process.env.ULTRON_SHOTS || path.join(ROOT, 'screenshots');
const DEV = !!process.env.ULTRON_DEV;
const LENGTH = 3.08;                      // duração da animação (s), T.end do intro-worker.js

// tom principal de cada tema e a versão do olho que a abertura desenha
const EYES = { sharingan: 'globe', dharmachakra: 'wheel', mangekyo: 'globe', rinnegan: 'globe' };
const HUES = { sharingan: 357, dharmachakra: 47, mangekyo: 147, rinnegan: 269 };

const phase = (hud, name) => hud.waitForFunction((n) => document.documentElement.dataset.intro === n, name, { timeout: 15_000 });

// Quanto da luz colorida de uma imagem está perto do tom do tema (0 a 1).
function hueShare(png, hue) {
  const { px } = decodePng(png);
  let near = 0, all = 0;
  for (let i = 0; i < px.length; i += 4 * 7) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    if (d < 40) continue;                  // preto, branco e cinza não contam
    const h = (60 * (mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360;
    all += d;
    if (Math.abs(((h - hue + 540) % 360) - 180) < 45) near += d;
  }
  return all ? near / all : 0;
}

// O aro em volta da íris é um tubo: tem crista clara e lados na sombra, e o olho se desloca
// uns px com o "olhar". Por isso vale o ponto mais claro da faixa do aro em cada ângulo;
// devolve o pior ângulo (0 a 255). Cai para menos de 70 se o desenho cobrir o aro.
// `cx`, `cy` e `R` em px CSS.
function rimMin(png, cx, cy, R, cssWidth) {
  const { w, px } = decodePng(png);
  const k = w / cssWidth;
  let min = 255;
  for (let deg = 0; deg < 360; deg++) {
    const a = (deg * Math.PI) / 180;
    let crest = 0;
    for (let q = 0.92; q <= 0.9751; q += 0.005) {
      const i = (Math.round((cy + Math.sin(a) * R * q) * k) * w + Math.round((cx + Math.cos(a) * R * q) * k)) * 4;
      crest = Math.max(crest, px[i], px[i + 1], px[i + 2]);
    }
    min = Math.min(min, crest);
  }
  return min;
}

// Parte escura (0 a 1) do miolo do olho: a pupila é um poço preto, não uma bola colorida.
function pupilDark(png, cx, cy, R, cssWidth) {
  const { w, px } = decodePng(png);
  const k = w / cssWidth;
  let dark = 0, all = 0;
  for (let y = -0.1; y <= 0.1; y += 0.005) for (let x = -0.1; x <= 0.1; x += 0.005) {
    const i = (Math.round((cy + y * R) * k) * w + Math.round((cx + x * R) * k)) * 4;
    all++;
    if (Math.max(px[i], px[i + 1], px[i + 2]) < 40) dark++;
  }
  return dark / all;
}

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

test('abertura da Central: fluida, com as cores e o olho de cada tema, dá para pular e fechar', async () => {
  test.setTimeout(150_000);
  if (!DEV) expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-intro-e2e-'));
  const args = ['--ultron-hidden', `--user-data-dir=${userData}`, '--use-fake-device-for-media-stream'];
  const app = DEV
    ? await electron.launch({ args: ['.', ...args], cwd: ROOT })
    : await electron.launch({ executablePath: EXE, args });
  fs.mkdirSync(SHOTS, { recursive: true });

  await app.evaluate(({ session }) => {
    // o modelo do Whisper (~80 MB) não faz falta aqui
    session.fromPartition('persist:central').webRequest.onBeforeRequest(
      { urls: ['https://huggingface.co/*', 'https://*.huggingface.co/*', 'https://*.hf.co/*'] },
      (_d, cb) => cb({ cancel: true })
    );
  });

  try {
    const bar = await app.firstWindow();
    const btn = bar.locator('#central-btn');
    await expect(btn).toBeVisible();
    const errors = [];
    const open = async () => {
      const [hud] = await Promise.all([app.waitForEvent('window'), btn.click()]);
      hud.on('pageerror', (e) => errors.push(e.message));
      return hud;
    };
    const close = async (hud) => {
      await hud.locator('#close').click({ noWaitAfter: true }).catch(() => {});
      await expect(btn).toHaveAttribute('aria-pressed', 'false');
    };
    // todos os temas do app estão na tabela lá de cima
    expect(await bar.evaluate(() => window.ULTRON_THEMES.map((t) => t.id))).toEqual(Object.keys(HUES));
    const hz = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().displayFrequency || 60);
    const period = 1000 / hz;
    const worst = [];

    for (const [i, theme] of Object.keys(HUES).entries()) {
      await bar.evaluate((t) => window.ULTRON_THEME.set(t), theme);
      const hud = await open();
      await phase(hud, 'running');
      if (i === 0) {
        // o HUD fica escondido (e o microfone desligado) enquanto o olho cobre a tela
        await expect(hud.locator('#intro')).toHaveCount(1);
        const hidden = await hud.evaluate(() => document.documentElement.dataset.intro !== 'running' ||
          ['.top', '.stack', '.log', '.ask', '#hud', '.scan'].every((s) => Number(getComputedStyle(document.querySelector(s)).opacity) < 0.01));
        expect(hidden).toBe(true);
        await expect(hud.locator('#s-mic')).toHaveText('--');
      }
      await phase(hud, 'done');
      const r = await hud.evaluate(() => ({ stats: window.ULTRON_INTRO.stats, error: window.ULTRON_INTRO.error }));
      expect(r.error, `${theme}: a animação rodou`).toBe(null);
      expect(r.stats.eye, `${theme}: olho da abertura`).toBe(EYES[theme]);
      console.log(`[abertura] ${theme} a ${hz} Hz:`, JSON.stringify(r.stats));

      /* ---- fluida: no ritmo do monitor, sem engasgos ---- */
      expect(r.stats.median, `${theme}: quadro típico`).toBeLessThan(period * 1.2);
      expect(r.stats.p95, `${theme}: 95% dos quadros`).toBeLessThan(period * 2.3);
      worst.push(r.stats.max);
      expect(r.stats.frames, `${theme}: quadros mostrados`).toBeGreaterThan((LENGTH / (period / 1000)) * 0.85);

      /* ---- acabou: nada da abertura sobra, tudo no lugar ---- */
      await expect(hud.locator('#intro')).toHaveCount(0);
      for (const sel of ['.top', '.stack .holo.claude', '.log', '.ask', '#hud']) await expect(hud.locator(sel)).toHaveCSS('opacity', '1');
      await expect(hud.locator('.stack .holo.claude')).toHaveCSS('transform', 'none');
      await expect(hud.locator('#ask')).toBeFocused();
      // o microfone liga sozinho depois
      if (i === 0) await expect(hud.locator('#s-mic')).toHaveText(/fake/i, { timeout: 10_000 });

      /* ---- instantes parados: a cor e o nome de cada tema ---- */
      await hud.evaluate(() => new Promise((res) => {
        window.__frozen = res;
        window.ULTRON_INTRO.play({
          theme: window.ULTRON_THEME.list.find((t) => t.id === window.ULTRON_THEME.current),
          scene: introScene, freeze: 0.1, frozen: () => window.__frozen()
        });
      }));
      for (const [t, name] of [[0.85, 'olho'], [1.24, 'choque'], [1.9, 'nome'], [2.7, 'portal']]) {
        await hud.evaluate((at) => new Promise((res) => { window.__frozen = res; window.ULTRON_INTRO.freeze(at); }), t);
        const png = await hud.screenshot({ path: path.join(SHOTS, `abertura-${theme}-${name}.png`) });
        expect(hueShare(png, HUES[theme]), `${theme} em ${t}s: cores do tema`).toBeGreaterThan(0.93);
        // olhos 3D: o aro em volta da íris inteiro, sem o desenho por cima
        if (name === 'nome' && EYES[theme] !== 'flat') {
          const { cx, cy, r: R } = await hud.evaluate(() => introScene());
          expect(rimMin(png, cx, cy, R, await hud.evaluate(() => innerWidth)), `${theme}: aro do olho`).toBeGreaterThan(120);
          if (EYES[theme] === 'globe') expect(pupilDark(png, cx, cy, R, await hud.evaluate(() => innerWidth)), `${theme}: pupila`).toBeGreaterThan(0.12);
        }
      }
      await close(hud);
    }

    // nenhuma parada que o olho perceba (uma das quatro pode pegar o Windows ocupado com outra coisa)
    expect(worst.filter((ms) => ms > 100).length, `pior quadro de cada abertura: ${worst.map(Math.round)} ms`).toBeLessThanOrEqual(1);

    /* ---- pular: qualquer tecla leva direto ao mergulho, e ela não vai para o campo ---- */
    {
      const hud = await open();
      await hud.waitForFunction(() => document.documentElement.dataset.lids);
      // o atalho Ctrl+Alt+U ainda apertado não pula
      await hud.evaluate(() => {
        window.__skips = 0;
        const skip = window.ULTRON_INTRO.skip;
        window.ULTRON_INTRO.skip = () => { window.__skips++; skip(); };
        for (const o of [{ key: 'u', ctrlKey: true, altKey: true }, { key: 'u', repeat: true }, { key: 'Control', ctrlKey: true }]) {
          document.dispatchEvent(new KeyboardEvent('keydown', { ...o, bubbles: true, cancelable: true }));
        }
      });
      expect(await hud.evaluate(() => window.__skips)).toBe(0);
      await hud.keyboard.press('x');
      await phase(hud, 'done');
      expect(await hud.evaluate(() => window.__skips)).toBe(1);
      const { frames } = await hud.evaluate(() => window.ULTRON_INTRO.stats);
      expect(frames, 'pulou parte da animação').toBeLessThan((LENGTH / (period / 1000)) * 0.75);
      await expect(hud.locator('#ask')).toHaveValue('');
      await close(hud);
    }

    /* ---- janela já visível antes do primeiro quadro (dois cliques rápidos no símbolo) ---- */
    {
      const [hud] = await Promise.all([
        app.waitForEvent('window'),
        bar.evaluate(() => { window.ultron.toggleCentral(); window.ultron.toggleCentral(); })
      ]);
      await phase(hud, 'done');
      expect(await hud.evaluate(() => window.ULTRON_INTRO.error)).toBe(null);
      // recarregar a página também não a deixa presa
      await hud.reload();
      await phase(hud, 'done');
      expect(await hud.evaluate(() => window.ULTRON_INTRO.error)).toBe(null);
      await close(hud);
    }

    /* ---- Esc no meio fecha a Central ---- */
    {
      const hud = await open();
      await hud.waitForFunction(() => document.documentElement.dataset.lids);
      await hud.keyboard.press('Escape').catch(() => {});
      await expect(btn).toHaveAttribute('aria-pressed', 'false', { timeout: 5000 });
    }
    expect(errors).toEqual([]);
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
