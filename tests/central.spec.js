// Central ULTRON: o símbolo no centro da barra abre o HUD; a linha de áudio, o
// detector de voz e a transcrição local (Whisper) funcionam com um microfone
// falso (um .wav com uma pergunta falada pela voz do Windows); sem chave, o
// enlace com o Claude responde com o aviso de credencial.
//
// Roda no executável empacotado (dist/win-unpacked/ULTRON.exe). Com ULTRON_DEV=1
// roda direto do código (electron .), sem precisar gerar o build.
//
// A pasta de dados fica em %TEMP%\ultron-e2e-central e NÃO é apagada no fim:
// assim o modelo do Whisper (~80 MB) só é baixado na primeira vez.
const { test, expect, _electron: electron } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'ULTRON.exe');
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const SHOTS = process.env.ULTRON_SHOTS || path.join(ROOT, 'screenshots');
const DATA = path.join(os.tmpdir(), 'ultron-e2e-central');
const WAV = path.join(os.tmpdir(), 'ultron-e2e-fala.wav');
const DEV = !!process.env.ULTRON_DEV;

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

// "Olá Ultron, qual é a capital da França?" na voz Maria (pt-BR) do Windows,
// com silêncio antes e depois, a 48 kHz: vira o microfone do teste.
function makeSpeech() {
  if (fs.existsSync(WAV)) return;
  const ps = `
    Add-Type -AssemblyName System.Speech
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'pt-BR' } | Select-Object -First 1
    if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }
    $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(48000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
    $s.SetOutputToWaveFile('${WAV.replace(/'/g, "''")}', $fmt)
    $pb = New-Object System.Speech.Synthesis.PromptBuilder
    $pb.AppendBreak([TimeSpan]::FromSeconds(2))
    $pb.AppendText('Olá Ultron, qual é a capital da França?')
    $pb.AppendBreak([TimeSpan]::FromSeconds(4))
    $s.Speak($pb); $s.Dispose()`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'ignore' });
}

const rect = (page, sel) => page.locator(sel).evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
});

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

test('símbolo da Central na barra, HUD com linha de áudio, voz transcrita pelo Whisper e enlace com o Claude', async () => {
  test.setTimeout(6 * 60_000);       // a primeira execução baixa o modelo do Whisper
  if (!DEV) expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);
  makeSpeech();

  fs.mkdirSync(DATA, { recursive: true });
  fs.rmSync(path.join(DATA, 'claude.json'), { force: true });     // sem chave salva
  const savedRun = readRunEntry();
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  const args = [
    `--user-data-dir=${DATA}`,
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${WAV}`
  ];
  const app = DEV
    ? await electron.launch({ args: ['.', ...args], cwd: ROOT, env })
    : await electron.launch({ executablePath: EXE, args, env });

  try {
    const bar = await app.firstWindow();
    await expect(bar).toHaveTitle('ULTRON');

    /* ---- o campo de texto saiu; no centro exato fica o símbolo ---- */
    await expect(bar.locator('#cmd')).toHaveCount(0);
    const btn = bar.locator('#central-btn');
    await expect(btn).toBeVisible();
    {
      const b = await rect(bar, '#central-btn');
      const barBox = await rect(bar, '.bar');
      expect(Math.abs((b.left + b.right) / 2 - (barBox.left + barBox.right) / 2)).toBeLessThan(3);
      expect(b.width).toBeLessThanOrEqual(32);
      expect(b.top).toBeGreaterThanOrEqual(0);
      expect(b.bottom).toBeLessThanOrEqual(36);
      // Wallpaper e Cofre à esquerda dele, Painel e Tema à direita
      expect((await rect(bar, '#vault-btn')).right).toBeLessThan(b.left);
      expect((await rect(bar, '#dash-btn')).left).toBeGreaterThan(b.right);
    }

    /* ---- abre a Central ---- */
    const [hud] = await Promise.all([app.waitForEvent('window'), btn.click()]);
    await expect(hud).toHaveTitle('ULTRON · Central');
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    // a página vem do protocolo próprio, isolada (Whisper com várias threads)
    expect(hud.url()).toBe('ultron://app/central/index.html');
    expect(await hud.evaluate(() => crossOriginIsolated)).toBe(true);
    // não repete o que só o Painel mostra: nada de clima, GitHub, agenda
    const text = await hud.locator('body').innerText();
    expect(text).not.toMatch(/clima|github|calend/i);

    /* ---- esquerda: três quadros (Claude, Computador, Central) alinhados ---- */
    expect(await hud.locator('.stack > .holo h2').allTextContents()).toEqual(['Claude', 'Computador', 'Central']);
    {
      const boxes = await hud.locator('.stack > .holo').evaluateAll((els) => els.map((el) => {
        const r = el.getBoundingClientRect();
        const c = getComputedStyle(el);
        return {
          left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height,
          clip: c.clipPath,
          // (largura > 0 e sólida em cada lado; com escala de tela 125% 1px vira 0.8px)
          borders: ['Top', 'Right', 'Bottom', 'Left'].map((k) => parseFloat(c[`border${k}Width`]) > 0 && c[`border${k}Style`] === 'solid')
        };
      }));
      const log = await rect(hud, '.log');
      expect(boxes).toHaveLength(3);
      for (const b of boxes) {
        expect(b.left).toBeCloseTo(boxes[0].left, 0);
        expect(b.right).toBeCloseTo(boxes[0].right, 0);
        // quadro fechado: nada recortado, borda nos quatro lados
        expect(b.clip).toBe('none');
        expect(b.borders).toEqual([true, true, true, true]);
      }
      // mesma distância entre eles; o de cima e o de baixo alinham com a Transcrição
      expect(boxes[1].top - boxes[0].bottom).toBeCloseTo(boxes[2].top - boxes[1].bottom, 0);
      expect(boxes[1].top - boxes[0].bottom).toBeGreaterThan(8);
      expect(boxes[0].top).toBeCloseTo(log.top, 0);
      expect(boxes[2].bottom).toBeCloseTo(log.bottom, 0);
      // a Transcrição também é um quadro fechado
      expect(await hud.locator('.log').evaluate((el) => getComputedStyle(el).clipPath)).toBe('none');
      // nada de conteúdo vazando de um quadro
      for (const sel of ['.claude', '.pc', '.central']) {
        const over = await hud.locator(`.stack .${sel.slice(1)}`).evaluate((el) => el.scrollHeight - el.clientHeight);
        expect(over, `conteúdo cabe em ${sel}`).toBeLessThanOrEqual(1);
      }
    }
    // quadro Claude
    await expect(hud.locator('#l-model')).toHaveText('Claude Opus 5.5');
    await expect(hud.locator('#l-status')).toHaveText('sem chave');
    await expect(hud.locator('#l-tokens')).toHaveText('0 ↑ · 0 ↓');
    await expect(hud.locator('#l-user')).toHaveText(os.userInfo().username);
    // quadro Computador: chega do processo principal
    await expect(hud.locator('#c-cpu')).toHaveText(/^\d+% · \S/, { timeout: 10_000 });
    await expect(hud.locator('#c-ram')).toHaveText(/^[\d,]+ \/ [\d,]+ GB · \d+%$/);
    await expect(hud.locator('#c-disk')).toHaveText(/^[\d,]+ \/ [\d,]+ GB · \d+%$/);
    // (GPU e internet vêm de processos à parte; o PowerShell demora a abrir com a máquina ocupada)
    await expect(hud.locator('#c-gpu')).not.toHaveText('--', { timeout: 30_000 });
    await expect(hud.locator('#c-net')).not.toHaveText('--', { timeout: 30_000 });
    await expect(hud.locator('#c-down')).toHaveText(/B\/s/, { timeout: 10_000 });
    await expect(hud.locator('#c-up')).toHaveText(/B\/s/);
    console.log('[central] computador:', JSON.stringify(await hud.locator('.pc dd').allTextContents()));
    expect(await hud.locator('#c-ram-m b').evaluate((b) => b.style.transform)).toMatch(/scaleX\(0\.\d+\)/);
    // quadro Central
    await expect(hud.locator('#s-tts')).not.toHaveText('--');

    /* ---- legenda da linha: só GRAVES, com a barra no centro da linha ---- */
    await expect(hud.locator('#vad-led')).toHaveCount(0);
    await expect(hud.locator('#line-legend > *')).toHaveCount(1);
    await expect(hud.locator('.bass-meter > span')).toHaveText('GRAVES');
    {
      const bar = await rect(hud, '.bass-meter b');
      // a linha e a barra ficam no centro da tela, embaixo do núcleo
      const mid = await hud.evaluate(() => innerWidth / 2);
      expect(Math.abs((bar.left + bar.right) / 2 - mid), 'barra dos graves no centro').toBeLessThan(1.5);
    }
    // o tema da barra pinta o HUD
    expect(await hud.evaluate(() => document.documentElement.dataset.theme)).toBe(await bar.evaluate(() => document.documentElement.dataset.theme));

    // o HUD está sendo desenhado (pixels acesos no núcleo e na linha)
    const lit = await hud.evaluate(() => {
      const c = document.getElementById('hud');
      const g = c.getContext('2d');
      const at = (fx, fy) => { const d = g.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data; return d[3]; };
      return { core: at(0.5, 0.4), line: at(0.5, 0.7) };
    });
    expect(lit.core).toBeGreaterThan(0);
    expect(lit.line).toBeGreaterThan(0);

    // sem voz no teste (não falar pelos alto-falantes de quem roda)
    // (a pasta de dados é reaproveitada: as preferências da execução anterior ficam salvas)
    if (await hud.locator('#tts-btn').getAttribute('aria-pressed') === 'true') await hud.locator('#tts-btn').click();
    await expect(hud.locator('#tts-btn')).toHaveAttribute('aria-pressed', 'false');
    if (await hud.locator('#mic-btn').getAttribute('aria-pressed') === 'false') await hud.locator('#mic-btn').click();
    await expect(hud.locator('#mic-btn')).toHaveAttribute('aria-pressed', 'true');

    /* ---- texto digitado: sem chave, o Claude responde com o aviso ---- */
    await hud.locator('#ask').fill('Oi, Ultron');
    await hud.locator('#ask').press('Enter');
    await expect(hud.locator('#log li.you').first()).toContainText('Oi, Ultron');
    await expect(hud.locator('#log li.ultron.err').first()).toContainText(/chave|credencial/i, { timeout: 30_000 });
    await expect(hud.locator('#l-status')).toHaveText(/sem chave|erro/);
    // cada mensagem é um balão fechado: você à direita, ULTRON à esquerda
    {
      const bubble = (sel) => hud.locator(sel).first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        const c = getComputedStyle(el);
        const box = el.parentElement.getBoundingClientRect();
        const closed = ['Top', 'Right', 'Bottom', 'Left'].every((k) => parseFloat(c[`border${k}Width`]) > 0 && c[`border${k}Style`] === 'solid');
        return { left: r.left - box.left, right: box.right - r.right, radius: parseFloat(c.borderTopLeftRadius), closed };
      });
      const you = await bubble('#log li.you');
      const ultron = await bubble('#log li.ultron');
      expect(you.radius).toBeGreaterThan(6);
      expect(ultron.radius).toBeGreaterThan(6);
      expect(you.closed).toBe(true);
      expect(ultron.closed).toBe(true);
      expect(you.right).toBeLessThan(you.left);          // encostado à direita
      expect(ultron.left).toBeLessThan(ultron.right);    // encostado à esquerda
    }

    /* ---- microfone falso: detector de voz + Whisper ---- */
    await expect(hud.locator('#s-mic')).not.toHaveText(/--|indispon|permiss/, { timeout: 15_000 });
    await expect(hud.locator('#s-stt')).toHaveText(/Whisper/, { timeout: 5 * 60_000 });
    console.log('[central] transcrição:', await hud.locator('#s-stt').textContent());
    const said = hud.locator('#log li.you.voice').first();
    await expect(said).toBeVisible({ timeout: 90_000 });
    const heard = await said.locator('p').textContent();
    console.log('[central] ouvido:', heard);
    expect(heard).toMatch(/capital/i);
    expect(heard).toMatch(/fran/i);
    await expect(hud.locator('#log li.ultron.err').nth(1)).toContainText(/chave|credencial/i, { timeout: 30_000 });

    // com voz no microfone a linha se mexe e os graves aparecem (espera a próxima fala do .wav)
    await expect.poll(() => hud.evaluate(() => Number(document.getElementById('bass-fill').style.transform.match(/[\d.]+/)?.[0] || 0)), { timeout: 30_000 }).toBeGreaterThan(0.05);

    fs.mkdirSync(SHOTS, { recursive: true });
    await hud.screenshot({ path: path.join(SHOTS, 'central.png') });

    /* ---- Esc fecha ---- */
    await hud.locator('#ask').blur();
    // (a janela fecha no meio do próprio comando)
    await hud.keyboard.press('Escape').catch(() => {});
    await expect(btn).toHaveAttribute('aria-pressed', 'false', { timeout: 10_000 });
  } finally {
    await app.close().catch(() => {});
    restoreRunEntry(savedRun);
  }
});
