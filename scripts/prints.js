// Refaz os prints do README em docs/prints/.
//
//   npx electron-builder --win --x64 --dir     (ou npm run dist:win)
//   npm run prints                             (ou: npm run prints -- cofre temas)
//
// Os nomes são os dos arquivos; rodar grupos ao mesmo tempo (cada um tem a sua pasta) é mais rápido.
//
// Abre o executável de dist/win-unpacked em modo invisível (--ultron-hidden), com uma pasta
// de dados temporária: não toca no ULTRON instalado, no Cofre nem nas configurações reais.
// As telas são as do app; os DADOS são todos inventados aqui. As respostas do processo
// principal (GitHub, clima, computador, Claude) são trocadas antes de as janelas abrirem,
// então nada do computador de quem roda aparece e nada é buscado na internet.
// As janelas são transparentes: o fundo é um papel de parede abstrato desenhado aqui.
const { _electron: electron } = require('@playwright/test');
const sharp = require('sharp');              // vem com o @huggingface/transformers
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const EXE = path.join(ROOT, 'dist', 'win-unpacked', 'ULTRON.exe');
const OUT = path.join(ROOT, 'docs', 'prints');
const BAR = 36;                              // altura da barra (main.js)
const SCALE = 1.5;
let W = 1440, H = 810;                       // tela de exemplo, 16:9 (a do Painel é maior)
const px = (v) => Math.round(v * SCALE);

const only = process.argv.slice(2);
const want = (name) => !only.length || only.includes(name);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- dados inventados ---- */
function demoData() {
  const pad = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const day = (n) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const days = {};
  let commits = 0, hours = 0, activeDays = 0, bestDay = { h: 0 }, run = 0, longest = 0;
  for (let i = -364; i <= 0; i++) {
    const weekend = [0, 6].includes(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i).getDay());
    if (i > -9 || rnd() > (weekend ? 0.7 : 0.25)) {
      const h = Number((rnd() ** 1.6 * 8 + 0.5).toFixed(1));
      const c = 1 + Math.floor(h * 1.6);
      days[day(i)] = { h, c };
      commits += c; hours += h; activeDays++;
      if (h > bestDay.h) bestDay = { h, date: day(i) };
      longest = Math.max(longest, ++run);
    } else run = 0;
  }
  const back = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 364).getDay();
  const wave = (i) => Math.sin(((i - 8) / 24) * 2 * Math.PI);
  const city = { name: 'Vila Exemplo', admin: 'Brasil', country: 'Brasil', lat: 0, lon: 0 };
  const avatar = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#2b2e35"/><circle cx="20" cy="15" r="7" fill="#aab0bb"/><path d="M6 40a14 14 0 0 1 28 0z" fill="#aab0bb"/></svg>');
  const GB = 1024 ** 3;
  return {
    dash: {
      state: {
        settings: { city, githubUser: 'dev-exemplo', hasToken: true },
        events: {
          [day(0)]: [{ id: 'a', time: '14:30', text: 'Reunião do projeto' }],
          [day(2)]: [{ id: 'b', time: '09:00', text: 'Entregar o relatório' }],
          [day(5)]: [{ id: 'c', time: '19:30', text: 'Aula de violão' }]
        },
        tasks: [
          { id: '1', text: 'Revisar o pull request', done: false },
          { id: '2', text: 'Escrever os testes', done: false },
          { id: '3', text: 'Publicar a versão nova', done: true }
        ],
        userName: 'Visitante'
      },
      weather: {
        city, current: { code: 1, isDay: true, temp: 24, feels: 25, humidity: 58, wind: 12, windDir: 120, pressure: 1016 },
        hourly: Array.from({ length: 24 }, (_, i) => ({ time: `${day(0)}T${pad(i)}:00`, temp: 22 + 5 * wave(i), humidity: Math.round(60 - 18 * wave(i)), pop: 10 })),
        daily: [1, 2, 3, 61, 95, 80, 0].map((code, i) => ({ date: day(i), code, max: 26 + (i % 3), min: 15 + (i % 4), pop: 10 + i * 9, uv: 7, sunrise: `${day(i)}T05:48`, sunset: `${day(i)}T18:32` }))
      },
      github: {
        fetchedAt: Date.now(), withToken: true, repoCount: 18, privateRepos: 7, stars: 42,
        name: 'Dev Exemplo', login: 'dev-exemplo', url: '#', avatar,
        totals: { commits, hours: Math.round(hours), activeDays, currentStreak: run, longestStreak: longest, bestDay },
        languages: [['JavaScript', 34], ['TypeScript', 22], ['Python', 15], ['CSS', 11], ['HTML', 8], ['C#', 6], ['Outros', 4, true]].map(([name, pct, other]) => ({ name, pct, other })),
        start: day(-364 - back), days,
        hourOfDay: [3, 1, 0, 0, 0, 1, 4, 12, 31, 52, 60, 48, 22, 35, 66, 81, 74, 58, 40, 44, 52, 38, 20, 9],
        weekdayHours: [34, 98, 112, 121, 104, 96, 47],
        topRepos: [['loja-virtual', 'TypeScript', 312], ['app-de-receitas', 'JavaScript', 233], ['robo-de-planilhas', 'Python', 151], ['site-pessoal', 'CSS', 96]]
          .map(([name, language, n], i) => ({ name, language, commits: n, private: i % 2 === 1 }))
      },
      system: { cpu: 18, ram: 46, memUsed: 14.7 * GB, memTotal: 32 * GB, uptime: 4 * 3600 + 1260, cpuModel: 'Processador de exemplo', cores: 16, disk: { drive: 'C:', total: 1000 * GB, free: 540 * GB } }
    },
    central: {
      user: 'visitante',
      system: {
        cpu: 18, cpuName: 'CPU de exemplo', cores: 16,
        ram: { total: 32 * GB, free: 17.3 * GB }, disk: { drive: 'C:', total: 1000 * GB, free: 540 * GB },
        gpu: { name: 'GPU de exemplo', util: 27, memUsed: 3 * GB, memTotal: 8 * GB, temp: 52 },
        net: { online: true, name: 'Wi-Fi', link: '866 Mbps', down: 2.4 * 1024 ** 2, up: 310 * 1024 }
      },
      replies: [
        'Marte é o quarto planeta a partir do Sol. O dia lá dura cerca de 24 horas e 37 minutos, quase igual ao nosso.',
        'Duas: Fobos e Deimos. Fobos está tão perto que dá mais de três voltas em Marte por dia.'
      ]
    }
  };
}

/* ---- voz de mentira para o microfone: um tom grave com harmônicos, em "sílabas" ---- */
function writeVoice(file) {
  const rate = 48000, n = rate * 6;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const env = t % 3 < 0.8 ? 0 : 0.35 + 0.65 * Math.abs(Math.sin(t * 9));
    let v = 0;
    for (let k = 1; k <= 14; k++) v += Math.sin(2 * Math.PI * (118 + 9 * Math.sin(t * 5)) * k * t + k) / k;
    buf.writeInt16LE(Math.round(v * env * 7000), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
}

/* ---- composição ---- */
const wallpaper = (w, h) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="s" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#27405f"/><stop offset=".55" stop-color="#7a5f7d"/><stop offset="1" stop-color="#d99a78"/></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#s)"/>
  <circle cx="1180" cy="420" r="95" fill="#ffe2bd" opacity=".85"/>
  <path d="M0 610L260 420L470 590L720 380L1010 620L1270 470L1600 640V900H0z" fill="#4a4866" opacity=".8"/>
  <path d="M0 720L330 560L640 730L930 590L1240 740L1600 610V900H0z" fill="#312f4a"/>
  <path d="M0 830L420 720L860 830L1230 750L1600 820V900H0z" fill="#1c1b2e"/>
</svg>`);

const label = (text, w, h, size = 26, color = '#e8eaf0') => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="0" y="${Math.round(h * 0.72)}" font-family="Segoe UI, sans-serif" font-size="${size}" font-weight="600" fill="${color}">${text}</text></svg>`);

// (direto pelo DevTools: o page.screenshot do Electron ignora a escala pedida)
const cdps = new WeakMap();
const shot = async (page) => Buffer.from((await cdps.get(page).send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
const save = async (img, name, width = 1600) => {
  const file = path.join(OUT, `${name}.webp`);
  await sharp(await img.png().toBuffer()).resize({ width, withoutEnlargement: true }).webp({ quality: 86, smartSubsample: true, effort: 6 }).toFile(file);
  console.log(`${name}.webp`, Math.round(fs.statSync(file).size / 1024), 'KB');
};
// a tela de exemplo: papel de parede, a barra em cima e uma janela embaixo dela
const screenOf = (bar, win) => sharp(wallpaper(px(W), px(H))).composite([
  ...(win ? [{ input: win, left: 0, top: px(BAR) }] : []),
  { input: bar, left: 0, top: 0 }
]);

async function main() {
  if (!fs.existsSync(EXE)) throw new Error(`Gere o executável antes: npm run dist:win (faltando ${EXE})`);
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-prints-'));
  const wav = path.join(tmp, 'voz.wav');
  writeVoice(wav);
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  const app = await electron.launch({
    executablePath: EXE, env,
    args: ['--ultron-hidden', `--user-data-dir=${path.join(tmp, 'dados')}`,
      '--disable-lcd-text', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`]
  });

  try {
    const bar = await app.firstWindow();
    await bar.locator('#central-btn').waitFor();

    /* dados inventados no lugar das respostas do processo principal; nada de internet */
    await app.evaluate(({ app: a, ipcMain, session }, data) => {
      const reply = (channel, fn) => {
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, async (e, ...args) => ({ ok: true, data: await fn(e, ...args) }));
      };
      const { dash, central } = data;
      dash.state.version = a.getVersion();
      reply('dash:state', () => dash.state);
      for (const k of ['weather', 'github', 'system']) reply(`dash:${k}`, () => dash[k]);

      const usage = { input: 0, output: 0, turns: 0, limit: null };
      const model = 'claude-opus-5-5';       // o mesmo de brain.js
      reply('central:status', () => ({ model, credential: 'chave salva', hasKey: true, usage, user: central.user, version: a.getVersion() }));
      reply('central:ask', () => {
        const text = central.replies[usage.turns % central.replies.length];
        usage.turns++; usage.input += 412; usage.output += 58;
        usage.limit = { remaining: 48200, max: 50000 };
        return { ok: true, text, ms: 900, usage, model };
      });
      for (const s of [session.defaultSession, session.fromPartition('persist:central')]) {
        s.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_d, cb) => cb({ cancel: true }));
      }
      // as medidas do computador saem do processo principal: vão as inventadas
      a.on('browser-window-created', (_e, win) => {
        const send = win.webContents.send.bind(win.webContents);
        win.webContents.send = (channel, ...args) => send(channel, ...(channel === 'central:system' ? [central.system] : args));
      });
    }, demoData());
    // tamanho e escala da tela de exemplo: não dependem do monitor de quem roda
    const fit = async (page, height) => {
      const cdp = await app.context().newCDPSession(page);
      cdps.set(page, cdp);
      await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height, deviceScaleFactor: SCALE, mobile: false });
      await page.waitForFunction(([w, k]) => innerWidth === w && devicePixelRatio > k - 0.01, [W, SCALE]);
    };
    await fit(bar, BAR);
    await bar.evaluate(() => document.fonts.ready);

    const setTheme = async (id) => { await bar.evaluate((t) => window.ULTRON_THEME.set(t), id); await sleep(500); };
    const open = async (btn) => {
      const [win] = await Promise.all([app.waitForEvent('window'), bar.locator(btn).click()]);
      await fit(win, H - BAR);
      return win;
    };
    const close = async (win, btn) => {
      await win.locator('#close').click({ noWaitAfter: true }).catch(() => {});
      await bar.locator(`${btn}[aria-pressed="false"]`).waitFor();
    };
    const barShot = async () => { await bar.evaluate(() => document.activeElement.blur()); await sleep(400); return shot(bar); };

    /* ---- barra: a tela inteira e, embaixo, os dois lados ampliados ---- */
    if (want('barra')) {
      await setTheme('sharingan');
      const b = await barShot();
      const half = px(W / 2), k = px(W) / (half + px(20));
      const side = (left) => sharp(b).extract({ left, top: 0, width: half + px(20), height: px(BAR) })
        .resize({ width: px(W) - px(60) }).png().toBuffer();
      const [l, r] = [await side(0), await side(half - px(20))];
      const zoomH = Math.round(px(BAR) * k);
      const deskH = px(330), gap = px(22), textH = px(26), w = px(W);
      const total = deskH + 2 * (gap + textH + zoomH) + gap;
      const desk = await sharp(wallpaper(w, px(H))).extract({ left: 0, top: px(190), width: w, height: deskH }).composite([{ input: b, left: 0, top: 0 }]).png().toBuffer();
      const strip = await sharp(wallpaper(w, px(H))).extract({ left: 0, top: px(190), width: w - px(60), height: zoomH }).png().toBuffer();
      const layers = [{ input: desk, left: 0, top: 0 }];
      [['Lado esquerdo e centro', l], ['Centro e lado direito', r]].forEach(([text, img], i) => {
        const y = deskH + gap + i * (gap + textH + zoomH);
        layers.push({ input: label(text, w - px(60), textH, px(17), '#b9bdc9'), left: px(30), top: y },
          { input: strip, left: px(30), top: y + textH }, { input: img, left: px(30), top: y + textH });
      });
      await save(sharp({ create: { width: w, height: total, channels: 4, background: '#101116' } }).composite(layers), 'barra');
    }

    /* ---- temas: os quatro, com a fileira de olhos aberta ---- */
    if (want('temas')) {
      const crop = px(554), w = px(W), rowH = Math.round(px(BAR) * (w / crop));
      const names = await bar.evaluate(() => window.ULTRON_THEMES.map((t) => ({ id: t.id, name: t.name, color: t.bar['--primary'] })));
      const layers = [];
      const textH = px(34), gap = px(14);
      for (const [i, t] of names.entries()) {
        await setTheme(t.id);
        await bar.locator('#theme-btn').click();
        await sleep(500);
        await bar.locator(`[data-theme-id="${t.id}"]`).hover();   // o status mostra o nome do olho sob o mouse
        await sleep(400);
        const b = await shot(bar);
        await bar.keyboard.press('Escape');
        // ponta esquerda (olho, nome e botões) colada na direita (fileira de olhos e hora)
        const part = (left, width) => sharp(b).extract({ left, top: 0, width, height: px(BAR) }).png().toBuffer();
        const cut = px(249);
        const joined = await sharp({ create: { width: crop, height: px(BAR), channels: 4, background: '#00000000' } })
          .composite([{ input: await part(0, cut), left: 0, top: 0 }, { input: await part(px(W) - (crop - cut), crop - cut), left: cut, top: 0 }]).png().toBuffer();
        const y = gap + i * (rowH + textH + gap);
        const bg = await sharp(wallpaper(w, px(H))).extract({ left: 0, top: 0, width: w, height: rowH }).png().toBuffer();
        layers.push({ input: label(t.name, w - px(40), textH, px(22), t.color), left: px(20), top: y },
          { input: bg, left: 0, top: y + textH }, { input: await sharp(joined).resize({ width: w }).png().toBuffer(), left: 0, top: y + textH });
      }
      await save(sharp({ create: { width: w, height: gap + names.length * (rowH + textH + gap), channels: 4, background: '#101116' } }).composite(layers), 'temas');
    }

    /* ---- Painel ---- */
    if (want('painel')) {
      await setTheme('mangekyo');
      [W, H] = [1760, 990];                 // tudo à vista, sem rolar os cartões
      await fit(bar, BAR);
      const dash = await open('#dash-btn');
      await dash.locator('.donut-seg').first().waitFor();
      await sleep(5000);                    // algumas leituras de CPU e as animações de entrada
      await save(screenOf(await barShot(), await shot(dash)), 'painel');
      await close(dash, '#dash-btn');
      [W, H] = [1440, 810];
      await fit(bar, BAR);
    }

    /* ---- Cofre: criado do zero na pasta temporária, com serviços e senhas inventados ---- */
    if (want('cofre')) {
      await setTheme('dharmachakra');
      const vault = await open('#vault-btn');
      await vault.locator('#master').fill('Senha-De-Exemplo-1');
      await vault.locator('#master2').fill('Senha-De-Exemplo-1');
      await vault.locator('#unlock').click();
      await vault.locator('#vault-view').waitFor();
      await vault.evaluate(async () => {
        const list = ['Streaming Exemplo', 'Loja Fictícia', 'Fórum de Teste', 'E-mail de Exemplo', 'Banco Imaginário'];
        for (const [i, title] of list.entries()) {
          const r = await window.vault.save({ title, fields: [
            { type: 'username', label: '', value: 'visitante' },
            { type: 'email', label: '', value: 'visitante@example.com' },
            { type: 'password', label: '', value: `inventada-${i}-0000` },
            { type: 'url', label: '', value: 'https://example.com/entrar' },
            { type: 'text', label: 'Lembrete', value: 'Entrada de demonstração' }
          ] });
          if (!r.ok) throw new Error(r.error);
        }
      });
      await vault.locator('#lock').click();
      await vault.locator('#lock-title', { hasText: 'Cofre bloqueado' }).waitFor();
      await vault.locator('#master').fill('Senha-De-Exemplo-1');
      await vault.locator('#unlock').click();
      await vault.locator('.entry', { hasText: 'Banco Imaginário' }).click();
      await sleep(800);
      await save(screenOf(await barShot(), await shot(vault)), 'cofre');
      await close(vault, '#vault-btn');
    }

    /* ---- Central, conversando, e a animação de abertura ---- */
    if (want('central') || want('abertura')) {
      await setTheme('sharingan');
      const hud = await open('#central-btn');
      await hud.waitForFunction(() => document.documentElement.dataset.intro === 'done', null, { timeout: 20_000 });
      // sem o modelo da transcrição (seria baixado): a voz de mentira só mexe a linha
      await hud.evaluate(() => {
        /* global stt, settle, setStt */
        stt.transcribe = () => settle();
        stt.fail = () => {};
        stt.onMessage = () => {};
      });
      for (const q of ['O que você sabe sobre Marte?', 'E quantas luas ele tem?']) {
        await hud.locator('#ask').fill(q);
        await hud.locator('#ask').press('Enter');
        await sleep(600);
      }
      await hud.waitForFunction(() => /MB\/s/.test(document.getElementById('c-down').textContent));
      await hud.evaluate(() => { document.getElementById('s-mic').textContent = 'Microfone de exemplo'; setStt('Whisper · GPU', 'ok'); document.activeElement.blur(); });
      await hud.waitForFunction(() => document.getElementById('state').dataset.state === 'voice' && document.getElementById('s-vad').textContent === 'detectada' && audio.level > 0.3); /* global audio */
      const final = await shot(hud);
      const b = await barShot();
      if (want('central')) await save(screenOf(b, final), 'central');

      if (want('abertura')) {
        await hud.evaluate(() => new Promise((res) => {
          /* global introScene */
          window.__frozen = res;
          window.ULTRON_INTRO.play({
            theme: window.ULTRON_THEME.list.find((t) => t.id === window.ULTRON_THEME.current),
            scene: introScene, freeze: 0.05, frozen: () => window.__frozen()
          });
        }));
        const frames = [], delay = [];
        const add = async (win, ms) => {
          frames.push(await sharp(await screenOf(b, win).png().toBuffer()).resize({ width: 800 }).png().toBuffer());
          delay.push(ms);
        };
        for (let t = 0.1; t < 3; t += 0.07) {
          await hud.evaluate((at) => new Promise((res) => { window.__frozen = res; window.ULTRON_INTRO.freeze(at); }), t);
          await add(await shot(hud), 70);
        }
        await add(final, 2200);
        const file = path.join(OUT, 'abertura.webp');
        await sharp(frames, { join: { animated: true } }).webp({ quality: 72, effort: 4, delay, loop: 0 }).toFile(file);
        console.log('abertura.webp', Math.round(fs.statSync(file).size / 1024), 'KB', frames.length, 'quadros');
      }
      await close(hud, '#central-btn');
    }
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
