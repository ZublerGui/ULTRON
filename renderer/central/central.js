'use strict';
// Central ULTRON: HUD holográfico procedural, linha de áudio com os graves,
// detector de voz, transcrição local (Whisper) e conversa com o Claude.
//
// Fluxo da voz:
//   microfone → detector de voz (energia acima do ruído de fundo, adaptativo)
//   → trecho falado (com 0,3 s antes do início) → 16 kHz → Whisper (worker)
//   → texto → Claude (processo principal, em streaming) → frases faladas pela voz do Windows.
// Enquanto o ULTRON fala, o microfone não escuta (senão ele ouviria a si mesmo).

const $ = (id) => document.getElementById(id);
const api = window.central;

/* =====================================================================
   estado geral
   ===================================================================== */
const STATE_TEXT = {
  idle: 'Microfone desligado',
  listening: 'Ouvindo',
  voice: 'Voz detectada',
  transcribing: 'Transcrevendo',
  thinking: 'Pensando',
  speaking: 'Falando',
  error: 'Atenção'
};

const prefs = {
  mic: localStorage.getItem('mic') !== 'off',
  tts: localStorage.getItem('tts') !== 'off'
};

let mode = 'idle';
function setMode(next) {
  if (!STATE_TEXT[next]) next = 'idle';
  if (next === mode && $('state').dataset.state === next) return;
  mode = next;
  $('state').dataset.state = next;
  $('state-text').textContent = STATE_TEXT[next];
  api.voice(next === 'error' ? 'idle' : next);
}

// Estado "de repouso": ouvindo se o microfone estiver ligado e funcionando.
function settle() {
  if (tts.busy()) return setMode('speaking');
  if (pendingAsk) return setMode('thinking');
  if (stt.busy) return setMode('transcribing');
  setMode(prefs.mic && audio.on ? 'listening' : 'idle');
}

/* =====================================================================
   cores do tema (lidas das variáveis CSS que o theme.js aplica)
   ===================================================================== */
const colors = { p: [232, 235, 239], s: [255, 255, 255] };
const probe = document.createElement('canvas').getContext('2d');
function toRgb(value, fallback) {
  probe.fillStyle = '#000';
  probe.fillStyle = value || '#000';
  const v = probe.fillStyle;   // normalizado: #rrggbb ou rgba(r, g, b, a)
  if (v[0] === '#') return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  const m = v.match(/[\d.]+/g);
  return m ? m.slice(0, 3).map(Number) : fallback;
}
function readColors() {
  const cs = getComputedStyle(document.documentElement);
  colors.p = toRgb(cs.getPropertyValue('--primary').trim(), colors.p);
  colors.s = toRgb(cs.getPropertyValue('--secondary').trim(), colors.s);
  // tema com secundária muito escura (ou igual à primária): clareia para o núcleo aparecer
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  if (lum(colors.s) < 60) colors.s = colors.s.map((v) => Math.round(v + (255 - v) * 0.6));
}
const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
document.addEventListener('ultron:theme', () => requestAnimationFrame(readColors));
readColors();

/* =====================================================================
   áudio: microfone, análise (linha e graves) e detector de voz
   ===================================================================== */
const FFT = 4096;                    // 48 kHz / 4096 ≈ 11,7 Hz por faixa: resolução boa nos graves
const BASS_LO = 20;
const BASS_HI = 250;

const audio = {
  on: false,
  ctx: null,
  stream: null,
  src: null,
  analyser: null,
  proc: null,
  time: null,
  freq: null,
  level: 0,          // 0..1 (suavizado) da voz
  bass: 0,           // 0..1 (suavizado) dos graves
  bassDb: -100,
  bassBins: new Float32Array(20),
  gate: 0            // 0..1: a linha só se mexe com voz acima do ruído
};

const vad = {
  floor: -62,        // ruído de fundo (dB), adaptativo
  db: -100,
  speaking: false,
  above: 0,
  below: 0,
  pre: [],           // ~0,3 s antes do início da fala
  buf: [],
  frameSec: 0,
  reset() { this.speaking = false; this.above = 0; this.below = 0; this.pre = []; this.buf = []; }
};

async function startMic() {
  if (audio.on) return;
  try {
    audio.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
  } catch (err) {
    $('s-mic').textContent = err && err.name === 'NotAllowedError' ? 'sem permissão' : 'indisponível';
    $('s-mic').className = 'bad';
    setMode('idle');
    return;
  }
  const ctx = audio.ctx || new AudioContext();
  audio.ctx = ctx;
  if (ctx.state === 'suspended') await ctx.resume();
  audio.src = ctx.createMediaStreamSource(audio.stream);
  audio.analyser = ctx.createAnalyser();
  audio.analyser.fftSize = FFT;
  audio.analyser.smoothingTimeConstant = 0.55;
  audio.time = new Float32Array(audio.analyser.fftSize);
  audio.freq = new Float32Array(audio.analyser.frequencyBinCount);
  // ScriptProcessor: amostras cruas para o detector de voz e para o Whisper
  audio.proc = ctx.createScriptProcessor(2048, 1, 1);
  vad.frameSec = 2048 / ctx.sampleRate;
  audio.proc.onaudioprocess = (e) => onFrame(e.inputBuffer.getChannelData(0));
  audio.src.connect(audio.analyser);
  audio.src.connect(audio.proc);
  audio.proc.connect(ctx.destination);   // saída fica em silêncio (não escrevemos nada nela)
  audio.on = true;

  const track = audio.stream.getAudioTracks()[0];
  $('s-mic').textContent = (track && track.label ? track.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') : 'ligado');
  $('s-mic').title = $('s-mic').textContent;
  $('s-mic').className = 'ok';
  stt.warm();
  settle();
}

function stopMic() {
  if (audio.proc) { audio.proc.onaudioprocess = null; audio.proc.disconnect(); }
  if (audio.src) audio.src.disconnect();
  if (audio.stream) for (const t of audio.stream.getTracks()) t.stop();
  audio.proc = audio.src = audio.stream = audio.analyser = null;
  audio.on = false;
  audio.level = audio.bass = audio.gate = 0;
  vad.reset();
  $('s-mic').textContent = 'desligado';
  $('s-mic').className = 'warn';
  $('s-vad').textContent = '--';
  settle();
}

// Detector de voz por energia, com ruído de fundo adaptativo e histerese.
function onFrame(input) {
  let sum = 0;
  for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
  const db = 10 * Math.log10(sum / input.length + 1e-12);
  vad.db = db;

  // O ULTRON falando: não escuta (o alto-falante entraria no microfone).
  if (tts.busy() || !prefs.mic) { if (vad.speaking) vad.reset(); return; }

  if (!vad.speaking) {
    // ruído de fundo: desce rápido, sobe devagar
    vad.floor = db < vad.floor ? vad.floor * 0.85 + db * 0.15 : vad.floor * 0.993 + db * 0.007;
    vad.floor = Math.min(-30, Math.max(-90, vad.floor));
  }
  const onAt = Math.max(vad.floor + 11, -54);
  const offAt = Math.max(vad.floor + 6, -58);
  const frame = new Float32Array(input);

  if (!vad.speaking) {
    vad.pre.push(frame);
    if (vad.pre.length * vad.frameSec > 0.35) vad.pre.shift();
    vad.above = db > onAt ? vad.above + 1 : 0;
    if (vad.above * vad.frameSec >= 0.12) {
      vad.speaking = true;
      vad.buf = vad.pre.slice();
      vad.pre = [];
      vad.below = 0;
      setMode('voice');
    }
    return;
  }

  vad.buf.push(frame);
  vad.below = db < offAt ? vad.below + 1 : 0;
  const dur = vad.buf.length * vad.frameSec;
  if (vad.below * vad.frameSec >= 0.8 || dur >= 25) endUtterance();
}

function endUtterance() {
  const frames = vad.buf;
  const voiced = (frames.length - vad.below) * vad.frameSec;
  vad.reset();
  if (voiced < 0.45) return settle();          // estalo, tosse, tecla: descarta
  // corta o silêncio do fim, deixando 0,25 s
  const keep = Math.min(frames.length, frames.length - vad.below + Math.ceil(0.25 / vad.frameSec));
  const len = keep * frames[0].length;
  const pcm = new Float32Array(len);
  for (let i = 0; i < keep; i++) pcm.set(frames[i], i * frames[0].length);
  to16k(pcm, audio.ctx.sampleRate).then((a16) => stt.transcribe(a16)).catch(() => settle());
}

async function to16k(pcm, rate) {
  if (rate === 16000) return pcm;
  const off = new OfflineAudioContext(1, Math.ceil(pcm.length * 16000 / rate), 16000);
  const buf = off.createBuffer(1, pcm.length, rate);
  buf.copyToChannel(pcm, 0);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start();
  const out = await off.startRendering();
  return out.getChannelData(0).slice();
}

// Leitura do analisador a cada quadro do HUD.
function analyse(dt) {
  if (!audio.on || !audio.analyser) {
    audio.level += (0 - audio.level) * Math.min(1, dt * 8);
    audio.bass += (0 - audio.bass) * Math.min(1, dt * 8);
    audio.gate += (0 - audio.gate) * Math.min(1, dt * 8);
    return;
  }
  audio.analyser.getFloatTimeDomainData(audio.time);
  audio.analyser.getFloatFrequencyData(audio.freq);
  const hz = audio.ctx.sampleRate / FFT;
  const lo = Math.max(1, Math.floor(BASS_LO / hz));
  const hi = Math.ceil(BASS_HI / hz);
  let e = 0;
  for (let i = lo; i <= hi; i++) e += Math.pow(10, audio.freq[i] / 10);
  const bassDb = 10 * Math.log10(e / (hi - lo + 1) + 1e-12);
  audio.bassDb = bassDb;
  // faixas dos graves para o anel em volta do núcleo
  const n = audio.bassBins.length;
  for (let k = 0; k < n; k++) {
    const i = lo + Math.floor((k / n) * (hi - lo + 1));
    const v = Math.min(1, Math.max(0, (audio.freq[i] + 95) / 65));
    audio.bassBins[k] += (v - audio.bassBins[k]) * Math.min(1, dt * 14);
  }

  // A linha só reage com som acima do ruído de fundo: parada, ela é reta.
  const over = vad.db - (vad.floor + 4);
  const gateTarget = !tts.busy() && prefs.mic && over > 0 ? Math.min(1, over / 14) : 0;
  audio.gate += (gateTarget - audio.gate) * Math.min(1, dt * (gateTarget > audio.gate ? 18 : 5));
  const lvl = Math.min(1, Math.max(0, (vad.db + 60) / 45)) * audio.gate;
  audio.level += (lvl - audio.level) * Math.min(1, dt * 12);
  const b = Math.min(1, Math.max(0, (bassDb + 80) / 50)) * audio.gate;
  audio.bass += (b - audio.bass) * Math.min(1, dt * (b > audio.bass ? 16 : 6));
}

/* =====================================================================
   transcrição (Whisper no worker)
   ===================================================================== */
// Frases que o Whisper costuma "ouvir" no silêncio ou no ruído.
const HALLUCINATION = /^(?:[.\s…♪-]*|obrigad[oa][.!\s]*|tchau[.!\s]*|legendas?\b.*|.*amara\.org.*|.*inscreva-se.*|\[.*\]|\(.*\))$/i;

const stt = {
  worker: null,
  ready: false,
  busy: false,
  nextId: 0,
  files: new Map(),
  startWorker() {
    if (this.worker) return;
    try {
      this.worker = new Worker('stt-worker.js', { type: 'module' });
    } catch (err) {
      this.fail('não carregou');
      return;
    }
    this.worker.onmessage = ({ data }) => this.onMessage(data);
    this.worker.onerror = () => this.fail('erro no worker');
  },
  warm() {
    this.startWorker();
    if (this.worker && !this.ready) {
      setStt('carregando…', 'warn');
      this.worker.postMessage({ type: 'load' });
    }
  },
  transcribe(audio16k) {
    this.startWorker();
    if (!this.worker) return settle();
    this.busy = true;
    setMode('transcribing');
    const id = ++this.nextId;
    this.worker.postMessage({ type: 'transcribe', id, audio: audio16k }, [audio16k.buffer]);
  },
  onMessage(m) {
    if (m.type === 'progress') {
      this.files.set(m.file, m);
      let loaded = 0;
      let total = 0;
      for (const f of this.files.values()) { loaded += f.loaded; total += f.total; }
      if (total) setStt(`baixando modelo ${Math.floor((100 * loaded) / total)}%`, 'warn');
    } else if (m.type === 'ready') {
      this.ready = true;
      setStt(`Whisper · ${m.device === 'webgpu' ? 'GPU' : `CPU ${m.threads}×`}`, 'ok');
    } else if (m.type === 'text') {
      this.busy = false;
      const text = m.text.replace(/\s+/g, ' ').trim();
      if (!text || text.length < 2 || HALLUCINATION.test(text)) return settle();
      $('s-stt').title = `última transcrição em ${m.ms} ms`;
      ask(text, 'voz');
    } else if (m.type === 'error') {
      this.busy = false;
      if (m.id == null) this.fail(m.message);
      else { setStt('falhou', 'bad'); $('s-stt').title = m.message; }
      settle();
    }
  },
  fail(msg) {
    this.ready = false;
    setStt('indisponível', 'bad');
    $('s-stt').title = msg || '';
  }
};

function setStt(text, cls) {
  $('s-stt').textContent = text;
  $('s-stt').className = cls || '';
}

/* =====================================================================
   voz do ULTRON (síntese do Windows), frase a frase enquanto o texto chega
   ===================================================================== */
const tts = {
  voice: null,
  queue: 0,
  pulse: 0,          // 0..1: batida das palavras, anima a linha e o núcleo
  speakingSince: 0,
  pick() {
    const voices = speechSynthesis.getVoices();
    const pt = voices.filter((v) => /^pt(-|_)BR/i.test(v.lang));
    this.voice = pt.find((v) => /antonio|daniel|male/i.test(v.name)) || pt.find((v) => /maria/i.test(v.name)) || pt[0] || null;
    $('s-tts').textContent = this.voice ? this.voice.name.replace(/^Microsoft\s+/, '').replace(/\s+-.*$/, '') : 'sem voz pt-BR';
    $('s-tts').className = this.voice ? 'ok' : 'warn';
  },
  busy() { return this.queue > 0; },
  say(text) {
    text = text.replace(/[*_#`>]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text || !prefs.tts) return;
    const u = new SpeechSynthesisUtterance(text);
    if (this.voice) u.voice = this.voice;
    u.lang = 'pt-BR';
    u.rate = 1.04;
    u.pitch = 0.62;          // um tom abaixo: voz mais grave
    this.queue++;
    u.onstart = () => { this.speakingSince = performance.now(); this.pulse = 1; setMode('speaking'); };
    u.onboundary = () => { this.pulse = 1; };
    const done = () => { this.queue = Math.max(0, this.queue - 1); if (!this.queue) settle(); };
    u.onend = done;
    u.onerror = done;
    speechSynthesis.speak(u);
    setMode('speaking');
  },
  stop() {
    this.queue = 0;
    speechSynthesis.cancel();
  }
};
speechSynthesis.onvoiceschanged = () => tts.pick();
tts.pick();

// Separa frases completas do texto que vai chegando.
const speech = {
  buf: '',
  feed(delta) {
    this.buf += delta;
    let m;
    while ((m = this.buf.match(/^([\s\S]*?[.!?…;:])(\s+|$)(?=\S|$)/)) && m[2]) {
      tts.say(m[1]);
      this.buf = this.buf.slice(m[0].length);
    }
    // frase longa sem pontuação: fala por vírgula para não ficar mudo
    if (this.buf.length > 220) {
      const cut = this.buf.lastIndexOf(',', 200);
      if (cut > 40) { tts.say(this.buf.slice(0, cut + 1)); this.buf = this.buf.slice(cut + 1); }
    }
  },
  flush() { if (this.buf.trim()) tts.say(this.buf); this.buf = ''; },
  clear() { this.buf = ''; }
};

/* =====================================================================
   conversa com o Claude
   ===================================================================== */
let reqId = 0;
let pendingAsk = null;          // { id, li }
const logEl = $('log');

function addLog(who, text, cls) {
  const empty = logEl.querySelector('.empty');
  if (empty) empty.remove();
  const li = document.createElement('li');
  li.className = who + (cls ? ' ' + cls : '');
  const b = document.createElement('b');
  b.textContent = who === 'you' ? 'Você' : 'ULTRON';
  const p = document.createElement('p');
  p.textContent = text;
  li.append(b, p);
  logEl.append(li);
  while (logEl.children.length > 60) logEl.firstElementChild.remove();
  logEl.scrollTop = logEl.scrollHeight;
  return li;
}

function emptyLog() {
  logEl.textContent = '';
  const li = document.createElement('li');
  li.className = 'empty';
  li.textContent = 'Fale com o ULTRON ou digite abaixo. A conversa aparece aqui.';
  logEl.append(li);
}

async function ask(text, via) {
  text = String(text || '').trim();
  if (!text) return;
  // Falou por cima: cancela a resposta anterior e a fala em andamento.
  if (pendingAsk) api.abort();
  tts.stop();
  speech.clear();

  const id = ++reqId;
  addLog('you', text, via === 'voz' ? 'voice' : '');
  const li = addLog('ultron', '', 'pending');
  pendingAsk = { id, li, text: '' };
  setMode('thinking');
  setLink('pensando…', 'warn');

  let r;
  try { r = await api.ask(text, id); } catch (err) { r = { ok: false, error: err.message }; }
  if (id !== reqId) return;      // já veio outra pergunta
  const p = li.querySelector('p');
  li.classList.remove('pending');
  pendingAsk = null;

  const res = r && r.ok ? r.data : { ok: false, message: (r && r.error) || 'Falha inesperada' };
  if (res.aborted) { li.remove(); return settle(); }
  if (!res.ok) {
    li.classList.add('err');
    p.textContent = res.message;
    setLink(/chave|credencial/i.test(res.message) ? 'sem chave' : 'erro', 'bad');
    $('l-status').title = res.message;
    speech.clear();
    tts.say(res.message);
  } else {
    p.textContent = res.text;
    speech.flush();
    setLink('online', 'ok');
    $('l-status').title = '';
  }
  if (res.ok && res.ms != null) $('l-status').title = `última resposta em ${(res.ms / 1000).toFixed(1).replace('.', ',')} s`;
  if (res.model) $('l-model').textContent = prettyModel(res.model);
  if (res.usage) showUsage(res.usage);
  settle();
}

api.onDelta(({ id, delta }) => {
  if (!pendingAsk || id !== pendingAsk.id) return;
  pendingAsk.text += delta;
  pendingAsk.li.querySelector('p').textContent = pendingAsk.text;
  logEl.scrollTop = logEl.scrollHeight;
  speech.feed(delta);
});

const nf = new Intl.NumberFormat('pt-BR');
// Tokens usados nesta conversa (enviados ↑ e recebidos ↓) e o limite por minuto
// que a conta ainda tem, lido da última resposta. Saldo de créditos a API não
// informa para uma chave comum: fica no Console da Anthropic.
function showUsage(u) {
  $('l-tokens').textContent = `${nf.format(u.input)} ↑ · ${nf.format(u.output)} ↓`;
  $('l-tokens').title = `${nf.format(u.input + u.output)} tokens em ${u.turns} ${u.turns === 1 ? 'resposta' : 'respostas'} nesta conversa`;
  const lim = u.limit;
  $('l-limit').textContent = lim ? `${nf.format(lim.remaining)} / ${nf.format(lim.max)}` : '--';
  $('l-limit').className = lim ? (lim.remaining < lim.max * 0.15 ? 'warn' : 'ok') : '';
  $('l-limit').title = 'Tokens por minuto que a conta ainda pode usar (vem com cada resposta). O saldo de créditos fica em console.anthropic.com.';
}
function prettyModel(id) {
  return String(id).replace(/^claude-/, 'Claude ').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/-(\d+)$/, ' $1')
    .replace(/\b(opus|sonnet|haiku|fable|mythos)\b/i, (w) => w[0].toUpperCase() + w.slice(1));
}
function setLink(text, cls) {
  $('l-status').textContent = text;
  $('l-status').className = cls || '';
}

async function refreshStatus() {
  const r = await api.status();
  if (!r || !r.ok) return;
  const s = r.data;
  $('l-model').textContent = prettyModel(s.model);
  $('l-user').textContent = s.user || '--';
  $('l-user').title = s.user || '';
  $('l-status').dataset.cred = s.credential;
  if (s.credential === 'nenhuma') { if (['--', 'pronto'].includes($('l-status').textContent)) setLink('sem chave', 'warn'); }
  else if ($('l-status').textContent === '--' || $('l-status').textContent === 'sem chave') setLink('pronto', 'ok');
  if (!$('l-status').title) $('l-status').title = `credencial: ${s.credential}`;
  showUsage(s.usage);
  return s;
}

/* =====================================================================
   quadro Computador (dados do processo principal a cada 2 s)
   ===================================================================== */
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const GB = 1024 ** 3;
const gb = (b) => nf1.format(b / GB);

function meter(id, pct) {
  const el = $(id);
  if (!el) return;
  const v = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  el.firstElementChild.style.transform = `scaleX(${(v / 100).toFixed(3)})`;
  el.classList.toggle('hot', v >= 90);
}

// bytes/s -> "3,2 MB/s" (e Mb/s no título, que é como a internet costuma ser medida)
function rate(bps) {
  if (bps == null) return 'medindo…';
  if (bps < 1024) return `${Math.round(bps)} B/s`;
  if (bps < 1024 ** 2) return `${Math.round(bps / 1024)} KB/s`;
  return `${nf1.format(bps / 1024 ** 2)} MB/s`;
}
const mbit = (bps) => (bps == null ? '' : `${nf1.format((bps * 8) / 1e6)} Mb/s`);

function setCell(id, text, cls, title) {
  const el = $(id);
  el.textContent = text;
  el.className = cls || '';
  el.title = title || text;
}

api.onSystem((d) => {
  if (d.disk) {
    const used = d.disk.total - d.disk.free;
    const pct = Math.round((100 * used) / d.disk.total);
    setCell('c-disk', `${gb(used)} / ${gb(d.disk.total)} GB · ${pct}%`, pct >= 90 ? 'warn' : '', `Disco ${d.disk.drive}: ${gb(d.disk.free)} GB livres`);
    meter('c-disk-m', pct);
  }
  if (d.ram) {
    const used = d.ram.total - d.ram.free;
    const pct = Math.round((100 * used) / d.ram.total);
    setCell('c-ram', `${gb(used)} / ${gb(d.ram.total)} GB · ${pct}%`, pct >= 90 ? 'warn' : '');
    meter('c-ram-m', pct);
  }
  if (d.cpu != null) {
    setCell('c-cpu', `${d.cpu}% · ${d.cpuName}`, d.cpu >= 90 ? 'warn' : '', `${d.cpuName} · ${d.cores} threads`);
    meter('c-cpu-m', d.cpu);
  }
  if (d.gpu) {
    const name = d.gpu.name.replace(/^(NVIDIA|AMD|Intel\(R\))\s+/i, '').replace(/GeForce\s+/i, '').replace(/\s+Laptop GPU$/i, '');
    if (d.gpu.util != null) {
      const vram = d.gpu.memTotal ? ` · ${gb(d.gpu.memUsed)}/${gb(d.gpu.memTotal)} GB` : '';
      setCell('c-gpu', `${d.gpu.util}% · ${name}`, d.gpu.util >= 90 ? 'warn' : '',
        `${d.gpu.name}${vram}${d.gpu.temp != null ? ` · ${Math.round(d.gpu.temp)} °C` : ''}`);
      meter('c-gpu-m', d.gpu.util);
    } else {
      setCell('c-gpu', name, '', d.gpu.name);
      meter('c-gpu-m', null);
    }
  }
  const n = d.net;
  if (n && n.online === false) {
    setCell('c-net', 'sem conexão', 'bad');
    setCell('c-down', '--');
    setCell('c-up', '--');
  } else if (n) {
    setCell('c-net', `${n.name} · ${String(n.link || '').replace(/\s*bps$/i, 'b/s').replace('.', ',')}`, 'ok', `Conectado por ${n.name}`);
    // "baixando": recebendo forte há alguns segundos (um download, uma atualização, um vídeo)
    setCell('c-down', n.downloading ? `baixando · ${rate(n.down)}` : rate(n.down), n.downloading ? 'ok' : '', mbit(n.down));
    setCell('c-up', rate(n.up), '', mbit(n.up));
  }
});

/* =====================================================================
   HUD procedural (canvas)
   ===================================================================== */
const cv = $('hud');
const g = cv.getContext('2d');
let W = 0;
let H = 0;
let DPR = 1;

// A linha de áudio fica embaixo do núcleo, entre os quadros da esquerda e a conversa (sem passar por baixo deles).
const lane = { x0: 0, x1: 0 };

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth;
  H = innerHeight;
  const left = document.querySelector('.stack').getBoundingClientRect().right;
  const right = document.querySelector('.log').getBoundingClientRect().left;
  // simétrica em volta do centro da tela (embaixo do núcleo), até o quadro mais próximo
  const half = Math.min(W / 2 - Math.max(W * 0.08, left + 48), Math.min(W * 0.92, right - 48) - W / 2);
  lane.x0 = W / 2 - Math.max(half, W * 0.15);
  lane.x1 = W / 2 + Math.max(half, W * 0.15);
  $('line-legend').style.left = `${(lane.x0 + lane.x1) / 2}px`;
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
}
addEventListener('resize', resize);
resize();

// gerador pseudoaleatório com semente: o desenho é procedural mas estável
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// anéis de segmentos (comprimentos e falhas gerados uma vez)
const R1 = rng(7);
const segRings = [0.78, 1.02, 1.22].map((rad, k) => {
  const segs = [];
  let a = 0;
  while (a < Math.PI * 2 - 0.05) {
    const len = 0.08 + R1() * (k === 1 ? 0.7 : 0.35);
    const gap = 0.03 + R1() * 0.12;
    segs.push([a, Math.min(Math.PI * 2, a + len), R1() < 0.25]);
    a += len + gap;
  }
  return { rad, segs, speed: (k % 2 ? -1 : 1) * (0.05 + k * 0.035), width: k === 1 ? 3 : 1.4 };
});

// partículas em órbitas inclinadas (3D simples)
const R2 = rng(42);
const particles = Array.from({ length: 140 }, () => ({
  r: 1.05 + R2() * 0.9,
  a: R2() * Math.PI * 2,
  tilt: (R2() - 0.5) * 1.6,
  spin: (R2() - 0.5) * 0.9,
  v: (0.08 + R2() * 0.25) * (R2() < 0.5 ? -1 : 1),
  size: 0.5 + R2() * 1.6
}));

let tPrev = performance.now();
let t = 0;
let thinkBoost = 0;
let speakEnv = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - tPrev) / 1000);
  tPrev = now;
  t += dt;
  analyse(dt);

  const thinking = mode === 'thinking' || mode === 'transcribing';
  thinkBoost += ((thinking ? 1 : 0) - thinkBoost) * Math.min(1, dt * 3);
  tts.pulse *= Math.pow(0.02, dt);              // a batida das palavras decai rápido
  const speaking = tts.busy() && mode === 'speaking';
  const speakTarget = speaking ? 0.35 + 0.65 * tts.pulse : 0;
  speakEnv += (speakTarget - speakEnv) * Math.min(1, dt * 10);

  g.clearRect(0, 0, W, H);
  drawCore(dt, thinking);
  drawLine();
  updateLegend();
  requestAnimationFrame(frame);
}

function drawCore(dt, thinking) {
  const cx = W / 2;
  const cy = H * 0.38;
  const R = Math.min(W, H) * 0.15;
  const { p, s } = colors;
  const energy = Math.max(audio.level, speakEnv * 0.8);
  const speed = 1 + thinkBoost * 3.5 + energy * 1.5;

  g.save();
  g.translate(cx, cy);
  g.globalCompositeOperation = 'lighter';

  // brilho de fundo
  const glow = g.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.9);
  glow.addColorStop(0, rgba(p, 0.16 + energy * 0.18));
  glow.addColorStop(0.5, rgba(p, 0.05));
  glow.addColorStop(1, rgba(p, 0));
  g.fillStyle = glow;
  g.beginPath();
  g.arc(0, 0, R * 1.9, 0, Math.PI * 2);
  g.fill();

  // anel externo com 180 marcas
  g.save();
  g.rotate(t * 0.03 * speed);
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    const long = i % 15 === 0;
    const r0 = R * 1.42;
    const r1 = r0 + (long ? 10 : 4);
    g.strokeStyle = rgba(p, long ? 0.55 : 0.22);
    g.lineWidth = long ? 1.4 : 1;
    g.beginPath();
    g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    g.stroke();
  }
  g.restore();

  // anéis de segmentos
  for (const ring of segRings) {
    g.save();
    g.rotate(t * ring.speed * speed);
    for (const [a0, a1, hot] of ring.segs) {
      g.strokeStyle = hot ? rgba(s, 0.75) : rgba(p, 0.45);
      g.lineWidth = ring.width;
      g.beginPath();
      g.arc(0, 0, R * ring.rad, a0, a1);
      g.stroke();
    }
    g.restore();
  }

  // varredura (radar) — mais rápida pensando
  g.save();
  g.rotate(t * (0.6 + thinkBoost * 4));
  const sweep = g.createConicGradient ? g.createConicGradient(0, 0, 0) : null;
  if (sweep) {
    sweep.addColorStop(0, rgba(s, 0.28 + thinkBoost * 0.25));
    sweep.addColorStop(0.12, rgba(p, 0.0));
    sweep.addColorStop(1, rgba(p, 0));
    g.fillStyle = sweep;
    g.beginPath();
    g.arc(0, 0, R * 1.2, 0, Math.PI * 2);
    g.arc(0, 0, R * 0.5, 0, Math.PI * 2, true);
    g.fill();
  }
  g.restore();

  // anel dos graves: cada faixa de 20–250 Hz empurra o anel para fora
  {
    const n = audio.bassBins.length;
    const base = R * 0.58;
    g.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2 - Math.PI / 2;
      // espelhado: graves mais fundos no topo e na base
      const k = Math.abs(((i / 120) * 2 * n) % (2 * n) - n);
      const k0 = Math.min(n - 1, Math.floor(k));
      const k1 = Math.min(n - 1, k0 + 1);
      const f = k - k0;
      const v = (audio.bassBins[k0] * (1 - f) + audio.bassBins[k1] * f) * audio.gate;
      const r = base + v * R * 0.16 + Math.sin(a * 6 + t * 2) * speakEnv * R * 0.04;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.strokeStyle = rgba(s, 0.35 + audio.bass * 0.5);
    g.lineWidth = 1.2 + audio.bass * 2;
    g.stroke();
  }

  // hexágono e triângulo internos
  g.save();
  g.rotate(-t * 0.12 * speed);
  polygon(6, R * 0.48, rgba(p, 0.5), 1.2);
  g.rotate(t * 0.3 * speed);
  polygon(3, R * 0.4, rgba(s, 0.3), 1);
  g.restore();

  // núcleo
  const coreR = R * (0.2 + energy * 0.08 + Math.sin(t * 2.2) * 0.01);
  const core = g.createRadialGradient(0, 0, 0, 0, 0, coreR * 2.4);
  core.addColorStop(0, rgba([255, 255, 255], 0.95));
  core.addColorStop(0.18, rgba(s, 0.9));
  core.addColorStop(0.45, rgba(p, 0.45));
  core.addColorStop(1, rgba(p, 0));
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, 0, coreR * 2.4, 0, Math.PI * 2);
  g.fill();

  // partículas em órbita
  for (const q of particles) {
    q.a += q.v * dt * speed;
    const x3 = Math.cos(q.a) * q.r * R;
    const y3 = Math.sin(q.a) * q.r * R * Math.cos(q.tilt);
    const z = Math.sin(q.a) * Math.sin(q.tilt);
    const rot = q.spin;
    const x = x3 * Math.cos(rot) - y3 * Math.sin(rot);
    const y = x3 * Math.sin(rot) + y3 * Math.cos(rot);
    const depth = (z + 1) / 2;
    g.fillStyle = rgba(depth > 0.6 ? s : p, 0.15 + depth * 0.55);
    g.beginPath();
    g.arc(x, y, q.size * (0.6 + depth * 0.8), 0, Math.PI * 2);
    g.fill();
  }

  // rótulos em volta do anel (estado e enlace)
  g.globalCompositeOperation = 'source-over';
  g.font = `600 10px Bahnschrift, 'Segoe UI', sans-serif`;
  g.fillStyle = rgba(p, 0.75);
  g.textAlign = 'center';
  const label = STATE_TEXT[mode].toUpperCase().split('').join(' ');
  g.fillText(label, 0, -R * 1.42 - 20);
  g.fillStyle = rgba(p, 0.45);
  g.fillText(`NÚCLEO ${String(Math.round(energy * 100)).padStart(3, '0')}`, 0, R * 1.42 + 28);
  g.restore();
}

function polygon(n, r, color, w) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
}

// A linha de áudio: reta em silêncio; com voz, a forma de onda do microfone
// mais uma onda larga e lenta empurrada pelos graves. Com o ULTRON falando, uma
// onda sintética na cor secundária, no ritmo das palavras.
const LINE_PTS = 360;
let bassPhase = 0;

function drawLine() {
  const y0 = H * 0.7;
  const { x0, x1 } = lane;
  const len = x1 - x0;
  const { p, s } = colors;
  // teto: a onda nunca encosta no núcleo nem na legenda de baixo
  const cap = Math.min(H * 0.05, 48);
  const ampMic = cap * 0.9 * audio.level;
  const ampBass = cap * 0.55 * audio.bass;
  const ampSpeak = cap * 0.7 * speakEnv;
  bassPhase += 0.04 + audio.bass * 0.12;

  // trilho e marcas da régua
  g.save();
  g.strokeStyle = rgba(p, 0.18);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x0 - 30, y0);
  g.lineTo(x1 + 30, y0);
  g.stroke();
  for (let i = 0; i <= 40; i++) {
    const x = x0 + (i / 40) * len;
    const tall = i % 5 === 0;
    g.strokeStyle = rgba(p, tall ? 0.3 : 0.12);
    g.beginPath();
    g.moveTo(x, y0 + 18);
    g.lineTo(x, y0 + (tall ? 26 : 22));
    g.stroke();
  }

  const time = audio.time;
  const pts = new Float32Array(LINE_PTS);
  for (let i = 0; i < LINE_PTS; i++) {
    const u = i / (LINE_PTS - 1);
    const env = Math.pow(Math.sin(Math.PI * u), 1.6);       // pontas presas na reta
    let y = 0;
    if (ampMic > 0.05 && time) {
      const idx = Math.floor(u * (time.length - 1));
      y += time[idx] * 3 * ampMic;
    }
    y += Math.sin(u * Math.PI * 3 + bassPhase) * ampBass * Math.pow(Math.sin(Math.PI * u), 3);
    if (ampSpeak > 0.05) {
      y += (Math.sin(u * 38 + t * 9) * 0.5 + Math.sin(u * 17 - t * 6) * 0.35 + Math.sin(u * 71 + t * 15) * 0.15) * ampSpeak;
    }
    pts[i] = Math.max(-cap, Math.min(cap, y * env));
  }

  const lineColor = speakEnv > audio.level ? s : p;
  const trace = () => {
    g.beginPath();
    for (let i = 0; i < LINE_PTS; i++) {
      const x = x0 + (i / (LINE_PTS - 1)) * len;
      if (i === 0) g.moveTo(x, y0 + pts[i]); else g.lineTo(x, y0 + pts[i]);
    }
  };
  g.globalCompositeOperation = 'lighter';
  // brilho largo (mais forte com graves), depois o fio
  trace();
  g.strokeStyle = rgba(lineColor, 0.12 + audio.bass * 0.25);
  g.lineWidth = 8 + audio.bass * 14;
  g.lineJoin = 'round';
  g.stroke();
  trace();
  g.strokeStyle = rgba(lineColor, 0.85);
  g.lineWidth = 2;
  g.stroke();
  trace();
  g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  g.lineWidth = 0.8;
  g.stroke();
  g.restore();
}

let legendTick = 0;
function updateLegend() {
  const on = vad.speaking;
  $('bass-fill').style.transform = `scaleX(${audio.bass.toFixed(3)})`;
  if (++legendTick % 6) return;          // textos: ~10 vezes por segundo
  const db = audio.on ? `${Math.round(audio.bassDb)} dB` : '--';
  $('bass-db').textContent = db;
  $('s-bass').textContent = db;
  $('s-floor').textContent = audio.on ? `${Math.round(vad.floor)} dB` : '--';
  if (audio.on) {
    $('s-vad').textContent = on ? 'detectada' : (tts.busy() ? 'pausado (falando)' : 'aguardando');
    $('s-vad').className = on ? 'ok' : '';
  }
}

/* =====================================================================
   controles
   ===================================================================== */
function syncButtons() {
  $('mic-btn').setAttribute('aria-pressed', String(prefs.mic));
  $('mic-btn').title = prefs.mic ? 'Microfone ligado (M)' : 'Microfone desligado (M)';
  $('tts-btn').setAttribute('aria-pressed', String(prefs.tts));
  $('tts-btn').title = prefs.tts ? 'O ULTRON responde em voz' : 'Respostas só em texto';
}

function toggleMic() {
  prefs.mic = !prefs.mic;
  localStorage.setItem('mic', prefs.mic ? 'on' : 'off');
  syncButtons();
  if (prefs.mic) startMic(); else stopMic();
}

$('mic-btn').addEventListener('click', toggleMic);
$('tts-btn').addEventListener('click', () => {
  prefs.tts = !prefs.tts;
  localStorage.setItem('tts', prefs.tts ? 'on' : 'off');
  if (!prefs.tts) tts.stop();
  syncButtons();
  settle();
});
$('new-btn').addEventListener('click', async () => {
  tts.stop();
  speech.clear();
  reqId++;
  pendingAsk = null;
  const r = await api.reset();
  if (r && r.ok) showUsage(r.data.usage);
  emptyLog();
  settle();
});
$('close').addEventListener('click', () => api.close());

$('ask-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('ask');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  ask(text, 'texto');
});

document.addEventListener('keydown', (e) => {
  if ($('key-dlg').open) return;
  const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
  if (e.key === 'Escape') {
    if (typing && $('ask').value) { $('ask').value = ''; return; }
    if (tts.busy()) { tts.stop(); settle(); return; }
    api.close();
    return;
  }
  if (!typing && (e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.altKey) toggleMic();
});

/* ---- chave do Claude ---- */
const dlg = $('key-dlg');
async function openKey() {
  const s = await refreshStatus();
  $('key-err').hidden = true;
  $('key-input').value = '';
  $('key-state').textContent = s && s.hasKey
    ? 'Já existe uma chave salva. Cole outra para trocar.'
    : s && s.credential !== 'nenhuma'
      ? `Usando a credencial do sistema (${s.credential}).`
      : 'Nenhuma chave salva ainda.';
  $('key-remove').hidden = !(s && s.hasKey);
  dlg.showModal();
  $('key-input').focus();
}
$('key-btn').addEventListener('click', openKey);
$('key-cancel').addEventListener('click', () => dlg.close());
$('key-remove').addEventListener('click', async () => {
  await api.setKey(null);
  dlg.close();
  setLink('sem chave', 'warn');
  refreshStatus();
});
$('key-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await api.setKey($('key-input').value);
  if (!r || !r.ok) {
    $('key-err').textContent = (r && r.error) || 'Não foi possível salvar';
    $('key-err').hidden = false;
    return;
  }
  dlg.close();
  setLink('pronto', 'ok');
  refreshStatus();
});

/* =====================================================================
   início
   ===================================================================== */
emptyLog();
syncButtons();
setStt('aguardando', '');
refreshStatus();
if (prefs.mic) startMic(); else { stopMic(); }
requestAnimationFrame(frame);
setTimeout(() => $('ask').focus({ preventScroll: true }), 50);
