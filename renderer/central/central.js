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
  starting: 'Iniciando',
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

let mode = 'starting';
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
const colors = { p: [232, 235, 239], s: [255, 255, 255], h: [232, 235, 239] };   // principal, detalhe, halo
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
  // halos quase transparentes sobre preto: o amarelo viraria verde-oliva, então o tema pode dar outro tom
  colors.h = toRgb(cs.getPropertyValue('--halo').trim() || cs.getPropertyValue('--primary').trim(), colors.p);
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
  starting: false,   // esperando o Windows liberar o microfone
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
  if (audio.on || audio.starting) return;
  audio.starting = true;
  try {
    audio.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
  } catch (err) {
    $('s-mic').textContent = err && err.name === 'NotAllowedError' ? 'sem permissão' : 'indisponível';
    $('s-mic').className = 'bad';
    audio.starting = false;
    setMode('idle');
    return;
  }
  const ctx = audio.ctx || new AudioContext();
  audio.ctx = ctx;
  if (ctx.state === 'suspended') await ctx.resume();
  audio.starting = false;
  // desligado enquanto o Windows liberava: não fica escutando
  if (!prefs.mic) { stopMic(); return; }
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
  form: '',          // como o worker carrega o modelo ('' = o mais econômico; ver stt-worker.js)
  last: null,        // trecho em transcrição, para repetir se o worker precisar ser trocado
  startWorker() {
    if (this.worker) return;
    try {
      this.worker = new Worker(`stt-worker.js${this.form && `?form=${this.form}`}`, { type: 'module' });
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
    this.last = { type: 'transcribe', id, audio: audio16k };
    this.worker.postMessage(this.last);
  },
  onMessage(m) {
    if (m.type === 'progress') {
      this.files.set(m.file, m);
      let loaded = 0;
      let total = 0;
      for (const f of this.files.values()) { loaded += f.loaded; total += f.total; }
      if (total) setStt(`baixando modelo ${Math.floor((100 * loaded) / total)}%`, 'warn');
    } else if (m.type === 'restart') {
      this.worker.terminate();
      this.worker = null;
      this.form = m.form;
      this.warm();
      if (this.busy && this.last && this.worker) this.worker.postMessage(this.last);
    } else if (m.type === 'ready') {
      this.ready = true;
      $('s-stt').dataset.light = String(!!m.light);   // carregado pela versão que gasta menos memória
      setStt(`Whisper · ${m.device === 'webgpu' ? 'GPU' : `CPU ${m.threads}×`}`, 'ok');
    } else if (m.type === 'text') {
      this.busy = false;
      this.last = null;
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

/* Tamanho e posição do núcleo e da linha de áudio.
   O núcleo é 40% maior que o original (R = 15% do menor lado da janela -> 21%),
   desde que caiba: de cima a baixo ele ocupa ~3,16 R (a frase do estado em cima e
   a de NÚCLEO/ROT embaixo), e embaixo dele ainda vêm a onda, a linha, a legenda dos
   graves e o campo para digitar. Se não couber, cresce o quanto der (nunca fica
   menor que o original) e a linha desce para abrir espaço. */
const HUD_TOP = 72;                    // abaixo do cabeçalho (logo, estado, botões)
const hud = { R: 0, cx: 0, cy: 0, lineY: 0, cap: 0 };

function fitHud(halfSpace) {
  const base = Math.min(W, H) * 0.15;
  const cap = Math.min(H * 0.05, 48);              // altura máxima da onda
  const lineMax = H - 144;                           // legenda e campo de digitar embaixo
  const room = lineMax - HUD_TOP - 34 - cap;         // folgas: frases (10 + 14) e onda (10)
  const fitV = room / 3.16;
  // dos lados: régua + espectro (~1,62 R + 16) sem chegar nos quadros
  const fitH = (Math.max(0, halfSpace) - 24) / 1.62;
  const R = Math.max(base, Math.min(base * 1.4, fitV, fitH));
  const slack = Math.max(0, room - 3.16 * R);
  hud.R = R;
  hud.cap = cap;
  hud.cy = HUD_TOP + 10 + 1.58 * R + slack * 0.4;
  hud.lineY = Math.min(lineMax, Math.max(H * 0.7, hud.cy + 1.58 * R + 24 + cap));
}

// A linha de áudio fica embaixo do núcleo, entre os quadros da esquerda e a conversa (sem passar por baixo deles).
const lane = { x0: 0, x1: 0 };

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth;
  H = innerHeight;
  // (offset*, e não getBoundingClientRect: a posição de layout, sem o deslocamento da abertura)
  const stack = document.querySelector('.stack');
  const left = stack.offsetLeft + stack.offsetWidth;
  const right = document.querySelector('.log').offsetLeft;
  // O núcleo, a linha e o campo de digitar ficam no meio do espaço entre os
  // quadros da esquerda e a Transcrição: a mesma distância dos dois lados
  // (os quadros são mais estreitos que a Transcrição, então não é o meio da tela).
  const mid = (left + right) / 2;
  hud.cx = mid;
  // a linha é simétrica em volta desse meio, até o quadro mais próximo
  const half = Math.min(mid - Math.max(W * 0.08, left + 48), Math.min(W * 0.92, right - 48) - mid);
  lane.x0 = mid - Math.max(half, W * 0.15);
  lane.x1 = mid + Math.max(half, W * 0.15);
  fitHud(half + 48);
  const legend = $('line-legend');
  legend.style.left = `${(lane.x0 + lane.x1) / 2}px`;
  document.querySelector('.ask').style.left = `${mid}px`;
  legend.style.top = `${hud.lineY + 46}px`;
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

/* ---------------------------------------------------------------------
   Núcleo 3D: o ULTRON como um planeta
   - esfera de pontos (distribuição de Fibonacci) girando em perspectiva, com
     luz: um lado iluminado, o outro na sombra, e a borda acesa pela atmosfera;
     a superfície é empurrada pelos graves (o equador pelos mais fundos) e ondula
     quando o ULTRON fala; uma faixa de varredura percorre as latitudes;
   - malha fina de meridianos e paralelos;
   - grãos de areia: um cinturão inclinado de milhares de grãos (os de dentro
     orbitam mais rápido, como num planeta de verdade) e uma nuvem de poeira
     rente à superfície. O que fica atrás do planeta some atrás dele;
   - brilho do núcleo por dentro, espectro do microfone nas laterais e régua de 360°.
   --------------------------------------------------------------------- */
const SPHERE_N = 1400;
const sphere = (() => {
  const xyz = new Float32Array(SPHERE_N * 3);
  const lat = new Float32Array(SPHERE_N);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < SPHERE_N; i++) {
    const y = 1 - (2 * (i + 0.5)) / SPHERE_N;
    const r = Math.sqrt(1 - y * y);
    const a = golden * i;
    xyz[i * 3] = Math.cos(a) * r;
    xyz[i * 3 + 1] = y;
    xyz[i * 3 + 2] = Math.sin(a) * r;
    lat[i] = Math.acos(y) / Math.PI;           // 0 no polo de cima, 1 no de baixo
  }
  return { xyz, lat };
})();

// aleatório com semente e distribuição normal (o desenho é procedural mas estável)
const R2 = rng(42);
const gauss = () => {
  const u = Math.max(1e-6, R2());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R2());
};

// cinturão: raio (mais denso perto do planeta), ângulo, espessura, velocidade (∝ r^-1,5), tamanho, brilho
const BELT_N = 2400;
// inclinação: compensa quase toda a altura da câmera (PITCH 0,4), então o anel é
// visto quase de lado e a parte da frente cruza o planeta perto do centro (não lá
// no topo)
const BELT_TILT = -0.27;
const BELT_YAW = 0.5;
const BELT_ROLL = -0.42;          // e mais inclinado em diagonal na tela
const cosRoll = Math.cos(BELT_ROLL);
const sinRoll = Math.sin(BELT_ROLL);
const belt = (() => {
  const r = new Float32Array(BELT_N), a = new Float32Array(BELT_N), h = new Float32Array(BELT_N);
  const w = new Float32Array(BELT_N), sz = new Float32Array(BELT_N), lum = new Float32Array(BELT_N);
  for (let i = 0; i < BELT_N; i++) {
    // duas faixas com uma divisão no meio (como os anéis de areia de um planeta)
    const outer = R2() < 0.42;
    r[i] = outer ? 1.74 + Math.abs(gauss()) * 0.12 : 1.3 + Math.abs(gauss()) * 0.2;
    a[i] = R2() * Math.PI * 2;
    h[i] = gauss() * 0.012 * r[i];
    w[i] = 0.32 / Math.pow(r[i], 1.5);
    sz[i] = 0.35 + Math.pow(R2(), 3) * 1.1;  // quase todos finos, alguns grãos maiores
    lum[i] = 0.35 + R2() * 0.65;
  }
  return { r, a, h, w, sz, lum };
})();

// poeira rente à superfície (uma "atmosfera" de grãos), girando devagar com o planeta
const HAZE_N = 900;
const haze = (() => {
  const xyz = new Float32Array(HAZE_N * 3), sz = new Float32Array(HAZE_N), lum = new Float32Array(HAZE_N);
  for (let i = 0; i < HAZE_N; i++) {
    let x = gauss(), y = gauss(), z = gauss();
    const n = Math.hypot(x, y, z) || 1;
    const r = 1.03 + Math.pow(R2(), 3) * 0.4;     // mais denso perto da superfície
    xyz[i * 3] = (x / n) * r; xyz[i * 3 + 1] = (y / n) * r; xyz[i * 3 + 2] = (z / n) * r;
    sz[i] = 0.3 + Math.pow(R2(), 3) * 0.8;
    lum[i] = 0.3 + R2() * 0.7;
  }
  return { xyz, sz, lum };
})();

const SPEC_N = 40;                               // barras do espectro por lado
const spec = new Float32Array(SPEC_N);

// Traços em volta do planeta, 10 números cada: ângulo, começo, comprimento, gira com a régua
// (0 ou 1), cor r g b, opacidade, meia espessura, ponta redonda (0 ou 1)
const RULER_N = 180;
const BAR = 10;
const bars = new Float32Array((RULER_N + SPEC_N * 2) * BAR);
let rulerFor = '';
let dial = 0;                                    // quanto a régua já girou

function updateDial(R, gate, dt) {
  const { p, s } = colors;
  dial = t * 0.02 * (1 + thinkBoost * 2);
  // régua de 360°: marcas finas, as de 15° mais longas (refeita só se o tamanho ou a cor mudar)
  if (rulerFor !== `${R} ${p}`) {
    rulerFor = `${R} ${p}`;
    for (let i = 0; i < RULER_N; i++) {
      const long = i % 15 === 0;
      bars.set([(i / RULER_N) * Math.PI * 2, R * 1.42 - (long ? 3 : 0), long ? 13 : 4, 1, ...p, long ? 0.45 : 0.18, long ? 0.7 : 0.5, 0], i * BAR);
    }
  }
  // espectro do microfone nas laterais (±60° em volta de 0° e 180°), espelhado
  const f = audio.freq;
  const hz = audio.ctx ? audio.ctx.sampleRate / FFT : 11.7;
  const width = Math.max(1.2, R * 0.012);
  for (let i = 0; i < SPEC_N; i++) {
    let v = 0;
    if (audio.on && f && gate > 0.001) {
      const lo = 80 * Math.pow(5000 / 80, i / SPEC_N);
      const hi = 80 * Math.pow(5000 / 80, (i + 1) / SPEC_N);
      let e = -140;
      for (let b = Math.floor(lo / hz); b <= Math.ceil(hi / hz); b++) e = Math.max(e, f[b] ?? -140);
      v = Math.min(1, Math.max(0, (e + 92) / 58)) * gate;
    }
    if (speakEnv > 0.02) v = Math.max(v, speakEnv * (0.25 + 0.75 * Math.abs(Math.sin(i * 0.55 + t * 8) * Math.sin(i * 0.21 - t * 5))));
    v = spec[i] += (v - spec[i]) * Math.min(1, dt * (v > spec[i] ? 18 : 6));
    const off = ((i + 0.5) / SPEC_N - 0.5) * (Math.PI * 2 / 3);   // -60°..+60°
    const c = v > 0.55 ? s : p;
    for (let side = 0; side < 2; side++) {
      const o = (RULER_N + i * 2 + side) * BAR;
      bars[o] = side ? Math.PI - off : off;
      bars[o + 1] = R * 1.42 + 16;
      bars[o + 2] = 2 + v * R * 0.2;
      bars[o + 4] = c[0]; bars[o + 5] = c[1]; bars[o + 6] = c[2];
      bars[o + 7] = 0.16 + v * 0.65;
      bars[o + 8] = width / 2;
      bars[o + 9] = 1;
    }
  }
}

// câmera: um pouco acima do equador, a uma distância fixa (perspectiva)
const PITCH = 0.4;
const CAM = 4.2;
const cosP = Math.cos(PITCH);
const sinP = Math.sin(PITCH);
// luz vindo do alto à esquerda, um pouco de frente (no espaço da câmera)
const LIGHT = (() => { const v = [-0.62, -0.5, 0.6]; const n = Math.hypot(...v); return v.map((c) => c / n); })();
// raio aparente do planeta na tela (em raios da esfera) e limite de oclusão
const DISC = CAM / Math.sqrt(CAM * CAM - 1);
let rotY = 0;
let cosY = 1;
let sinY = 0;
const P = new Float32Array(4);                   // saída do view(): x, y, z, escala

function view(x, y, z, spin) {
  if (spin) {
    const x1 = x * cosY + z * sinY;
    z = -x * sinY + z * cosY;
    x = x1;
  }
  const y2 = y * cosP - z * sinP;
  const z2 = y * sinP + z * cosP;
  const k = CAM / (CAM - z2);
  P[0] = x * k; P[1] = y2 * k; P[2] = z2; P[3] = k;
}

// atrás do planeta e dentro do disco dele: escondido
const hidden = () => P[2] < 0 && P[0] * P[0] + P[1] * P[1] < DISC * DISC * 0.98;

function bassAt(lat) {
  const n = audio.bassBins.length;
  const m = 1 - Math.abs(2 * lat - 1);           // 1 no equador, 0 nos polos
  const f = (1 - m) * (n - 1);
  const k0 = Math.floor(f);
  const k1 = Math.min(n - 1, k0 + 1);
  return audio.bassBins[k0] + (audio.bassBins[k1] - audio.bassBins[k0]) * (f - k0);
}

let tPrev = performance.now();
let t = 0;
let thinkBoost = 0;
let speakEnv = 0;

// Montagem do HUD quando o portal da abertura se abre: a areia vem de longe e vira o
// planeta, a linha de áudio cresce do meio. 0 = tudo espalhado, 1 = pronto.
const BOOT = 1.5;                                // segundos
let covered = true;                              // a abertura ainda cobre a tela
let boot = 0;
let warm = 4;
let halfRate = false;
let tick = 16;                                   // ms entre os quadros do monitor
let rafPrev = 0;
const bootStep = (from, to) => 1 - Math.pow(1 - Math.min(1, Math.max(0, (boot - from) / (to - from))), 4);

const atRest = () => audio.gate < 0.01 && audio.bass < 0.005 && audio.level < 0.005 && speakEnv < 0.005 &&
  thinkBoost < 0.005 && !vad.speaking && !tts.busy() && mode !== 'thinking' && mode !== 'transcribing';

function frame(now) {
  // portal ainda pequeno e a animação no auge: metade dos quadros basta aqui atrás
  if (!covered && boot < 0.18 && (halfRate = !halfRate)) return requestAnimationFrame(frame);
  // Sem voz nem resposta em andamento o planeta anda menos de meio pixel por quadro: num
  // monitor de 120 Hz ou mais, desenhar um quadro sim e outro não dá na mesma para o olho.
  tick += (Math.min(50, now - rafPrev) - tick) * 0.05;
  rafPrev = now;
  if (boot === 1 && tick < 9.5 && atRest() && (halfRate = !halfRate)) return requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - tPrev) / 1000);
  tPrev = now;
  // atrás das pálpebras ninguém vê: só os primeiros quadros são desenhados, para o HUD
  // já estar aquecido quando o portal abrir; depois sobra máquina para a animação
  if (covered && warm-- <= 0) return requestAnimationFrame(frame);
  if (!covered && boot < 1) {
    boot = Math.min(1, boot + dt / BOOT);
    // o microfone e o Whisper (carrega o modelo na placa de vídeo) só com tudo no lugar,
    // para a entrada não engasgar
    if (boot === 1) { if (prefs.mic) startMic(); api.settled(); }
  }
  t += dt;
  analyse(dt);

  const thinking = mode === 'thinking' || mode === 'transcribing';
  thinkBoost += ((thinking ? 1 : 0) - thinkBoost) * Math.min(1, dt * 3);
  tts.pulse *= Math.pow(0.02, dt);              // a batida das palavras decai rápido
  const speaking = tts.busy() && mode === 'speaking';
  const speakTarget = speaking ? 0.35 + 0.65 * tts.pulse : 0;
  speakEnv += (speakTarget - speakEnv) * Math.min(1, dt * 10);

  g.clearRect(0, 0, W, H);
  drawCore(dt);
  drawLine();
  updateLegend(now);
  requestAnimationFrame(frame);
}

function drawCore(dt) {
  const cx = hud.cx;                             // meio entre os quadros e a Transcrição
  const cy = hud.cy;
  const R = hud.R;                               // 40% maior que o original quando cabe (fitHud)
  const Rs = R * 0.62;                           // raio do planeta na tela
  const px = Math.max(0.7, Rs / 95);             // escala dos pontos
  const { p, s } = colors;
  const energy = Math.max(audio.level, speakEnv * 0.8);
  const gate = audio.gate;
  const bass = audio.bass;
  const form = bootStep(0, 0.75);                // o planeta se formando
  const spinSpeed = 0.2 + thinkBoost * 1.3 + energy * 0.4 + (1 - form) * 5;

  rotY += dt * spinSpeed;
  cosY = Math.cos(rotY);
  sinY = Math.sin(rotY);

  g.save();
  g.translate(cx, cy);
  g.globalAlpha = covered ? 1 : bootStep(0, 0.4);
  g.globalCompositeOperation = 'lighter';

  // brilho de fundo
  const glow = g.createRadialGradient(0, 0, Rs * 0.2, 0, 0, R * 1.9);
  glow.addColorStop(0, rgba(colors.h, 0.12 + energy * 0.14));
  glow.addColorStop(0.45, rgba(colors.h, 0.035));
  glow.addColorStop(1, rgba(colors.h, 0));
  g.fillStyle = glow;
  g.beginPath();
  g.arc(0, 0, R * 1.9, 0, Math.PI * 2);
  g.fill();

  // luz do núcleo vista por dentro do planeta
  const coreR = Rs * (0.13 + energy * 0.07 + Math.sin(t * 2.2) * 0.006);
  const core = g.createRadialGradient(0, 0, 0, 0, 0, coreR * 3);
  core.addColorStop(0, rgba([255, 255, 255], 0.75));
  core.addColorStop(0.14, rgba(s, 0.7));
  core.addColorStop(0.4, rgba(colors.h, 0.3));
  core.addColorStop(1, rgba(colors.h, 0));
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, 0, coreR * 3, 0, Math.PI * 2);
  g.fill();

  // atmosfera: borda acesa em volta do disco do planeta
  {
    const r0 = Rs * DISC;
    const atm = g.createRadialGradient(0, 0, r0 * 0.9, 0, 0, r0 * 1.22);
    atm.addColorStop(0, rgba(colors.h, 0));
    atm.addColorStop(0.32, rgba(colors.h, 0.16 + energy * 0.1 + bass * 0.12));
    atm.addColorStop(1, rgba(colors.h, 0));
    g.fillStyle = atm;
    g.beginPath();
    g.arc(0, 0, r0 * 1.22, 0, Math.PI * 2);
    g.fill();
  }

  drawPlanet({ R, Rs, px, energy, gate, bass, form, dt });

  // rótulos: estado em cima, telemetria embaixo
  g.globalCompositeOperation = 'source-over';
  g.textAlign = 'center';
  g.font = `600 10px Bahnschrift, 'Segoe UI', sans-serif`;
  g.fillStyle = rgba(p, 0.78);
  g.fillText(STATE_TEXT[mode].toUpperCase().split('').join(' '), 0, -R * 1.58);
  g.fillStyle = rgba(p, 0.45);
  const deg = String(Math.round(((rotY * 180) / Math.PI) % 360)).padStart(3, '0');
  g.fillText(`NÚCLEO ${String(Math.round(energy * 100)).padStart(3, '0')}  ·  ROT ${deg}°  ·  ${nf.format(SPHERE_N + BELT_N + HAZE_N)} PARTÍCULAS`, 0, R * 1.58 + 8);
  g.restore();
}

/* ---------------------------------------------------------------------
   Partículas do planeta: a placa de vídeo calcula e desenha (planet.js). Num PC sem
   WebGL2, drawPlanet2D faz o mesmo desenho no processador.
   --------------------------------------------------------------------- */
const LV = 5;                                    // tons de luz dos pontos e dos grãos
const MESH_W = 0.7;                              // espessura da malha
const scatter = (i) => 0.5 + ((i * 7) % 11) * 0.16;   // o quanto cada ponto vem de longe na montagem

// malha fina: 6 meridianos e 5 paralelos em trechos (x, y, z do começo e do fim)
const mesh = (() => {
  const STEPS = 48;
  const out = [];
  const ring = (at) => {
    for (let k = 0; k < STEPS; k++) out.push(...at((k / STEPS) * Math.PI * 2), ...at(((k + 1) / STEPS) * Math.PI * 2));
  };
  for (let m = 0; m < 6; m++) {
    const lon = (m / 6) * Math.PI;
    ring((a) => [Math.sin(a) * Math.cos(lon), Math.cos(a), Math.sin(a) * Math.sin(lon)]);
  }
  for (const y of [-0.7, -0.36, 0, 0.36, 0.7]) {
    const r = Math.sqrt(1 - y * y);
    ring((a) => [Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return new Float32Array(out);
})();

const parts = {
  surface: sphere.xyz,
  surfaceInfo: new Float32Array(SPHERE_N * 2).map((_, i) => (i % 2 ? scatter(i >> 1) : sphere.lat[i >> 1])),
  grains: new Float32Array((BELT_N + HAZE_N) * 4),
  grainsLook: new Float32Array((BELT_N + HAZE_N) * 2),
  mesh,
  bars
};
for (let i = 0; i < BELT_N; i++) {
  parts.grains.set([belt.r[i], belt.a[i], belt.h[i], belt.w[i]], i * 4);
  parts.grainsLook.set([belt.sz[i], belt.lum[i]], i * 2);
}
for (let i = 0; i < HAZE_N; i++) {
  parts.grains.set([haze.xyz[i * 3], haze.xyz[i * 3 + 1], haze.xyz[i * 3 + 2], -1], (BELT_N + i) * 4);
  parts.grainsLook.set([haze.sz[i], haze.lum[i] * 0.8], (BELT_N + i) * 2);
}
// até onde chega o grão mais distante (em raios do planeta), com os graves no máximo
const REACH = (() => {
  const r = belt.r.reduce((m, v) => Math.max(m, v), 1.45) * 1.07;
  return (r * CAM) / Math.sqrt(CAM * CAM - r * r) + 0.05;
})();

let planet = null;
try { planet = window.ULTRON_PLANET.create(parts); } catch (err) { console.warn(err); }

let orbit = 0;                                   // quanto o cinturão já andou (soma do tempo x velocidade)
let push = 1;
let scan = 0;
let band = 0;
const tones = Array.from({ length: 14 }, () => [colors.p, 0]);   // cor e opacidade de cada tom

function drawPlanet({ R, Rs, px, energy, gate, bass, form, dt }) {
  const { p, s } = colors;
  updateDial(R, gate, dt);
  orbit += dt * (1 + thinkBoost * 2.5 + energy * 0.8);
  push = 1 + bass * 0.07 + (1 - bootStep(0, 1)) * 1.7;
  scan = ((t * (0.16 + thinkBoost * 0.9)) % 1.3) - 0.15;
  band = 0.02 + thinkBoost * 0.02;
  if (orbit > 600) {                             // o ângulo recomeça de vez em quando: número grande perde precisão
    for (let i = 0; i < BELT_N; i++) parts.grains[i * 4 + 1] = belt.a[i] = (belt.a[i] + belt.w[i] * orbit) % (Math.PI * 2);
    orbit = 0;
    if (planet) planet.refresh();
  }
  for (let b = 0; b < LV; b++) {
    const k = (b + 0.5) / LV;
    tones[b] = [k > 0.75 ? mix(p, s, (k - 0.75) * 2) : p, 0.06 + k * 0.85 + energy * 0.1];
    tones[6 + b] = [p, 0.08 + k * 0.6];
  }
  tones[5] = [s, 0.95];
  tones[11] = [mix(p, s, 0.6), 0.9];
  tones[12] = [p, 0.035];
  tones[13] = [p, 0.15 + energy * 0.12];

  // só o pedaço da tela que o planeta ocupa (na montagem a areia vem de fora: a tela toda)
  const reach = boot < 1 && !covered ? Infinity : Math.max(REACH * Rs, R * 1.62 + 18) * DPR + 4;
  const x0 = Math.max(0, Math.floor(hud.cx * DPR - reach)), x1 = Math.min(cv.width, Math.ceil(hud.cx * DPR + reach));
  const y0 = Math.max(0, Math.floor(hud.cy * DPR - reach)), y1 = Math.min(cv.height, Math.ceil(hud.cy * DPR + reach));
  const ok = planet && x1 > x0 && y1 > y0 && planet.draw({
    w: x1 - x0, h: y1 - y0, x: hud.cx * DPR - x0, y: hud.cy * DPR - y0,
    scale: Rs * DPR, px: px * DPR, lineWidth: MESH_W * DPR,
    rot: rotY, pitch: PITCH, cam: CAM, disc: DISC, light: LIGHT,
    bass: audio.bassBins, gate, speak: speakEnv, wave: (t * 9) % (Math.PI * 2), form, scan, band,
    orbit, push, tilt: BELT_TILT, yaw: BELT_YAW, roll: BELT_ROLL,
    tones, alpha: g.globalAlpha, dial, dpr: DPR
  });
  if (!ok) return drawPlanet2D(Rs, px, gate, form);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.drawImage(planet.canvas, x0, y0);
  g.restore();
}

function drawPlanet2D(Rs, px, gate, form) {
  // régua e espectro
  for (let o = 0; o < bars.length; o += BAR) {
    const a = bars[o] + bars[o + 3] * dial, r0 = bars[o + 1], r1 = r0 + bars[o + 2];
    g.strokeStyle = rgba(bars.subarray(o + 4, o + 7), bars[o + 7]);
    g.lineWidth = bars[o + 8] * 2;
    g.lineCap = bars[o + 9] ? 'round' : 'butt';
    g.beginPath();
    g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    g.stroke();
  }
  g.lineCap = 'butt';

  // malha fina (o lado de trás quase some)
  const front = new Path2D();
  const back = new Path2D();
  for (let i = 0; i < mesh.length; i += 6) {
    view(mesh[i], mesh[i + 1], mesh[i + 2], true);
    const ax = P[0] * Rs, ay = P[1] * Rs, az = P[2];
    view(mesh[i + 3], mesh[i + 4], mesh[i + 5], true);
    const path = az + P[2] >= 0 ? front : back;
    path.moveTo(ax, ay);
    path.lineTo(P[0] * Rs, P[1] * Rs);
  }
  g.lineWidth = MESH_W;
  for (const [path, k] of [[back, 12], [front, 13]]) { g.strokeStyle = rgba(...tones[k]); g.stroke(path); }

  // superfície: pontos com luz (lado aceso, terminador e lado escuro) + faixa da varredura
  const path = Array.from({ length: 12 }, () => new Path2D());
  const { xyz, lat } = sphere;
  for (let i = 0; i < SPHERE_N; i++) {
    const la = lat[i];
    const d = 1 + bassAt(la) * gate * 0.22 + speakEnv * 0.05 * Math.sin(la * 26 - t * 9) + (1 - form) * scatter(i);
    view(xyz[i * 3] * d, xyz[i * 3 + 1] * d, xyz[i * 3 + 2] * d, true);
    const nx = P[0] / P[3] / d, ny = P[1] / P[3] / d, nz = P[2] / d;   // normal no espaço da câmera
    const x = P[0] * Rs, y = P[1] * Rs;
    // lado de trás: bem apagado; frente: luz difusa + borda (atmosfera)
    let v;
    if (nz < 0) v = 0.05 + (1 + nz) * 0.08;
    else {
      const diff = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const rim = Math.pow(1 - nz, 3) * 0.55;
      v = Math.min(1, 0.1 + diff * 0.85 + rim);
    }
    const size = (0.3 + v * 0.75) * px * P[3];
    const to = path[Math.abs(la - scan) < band && nz > -0.1 ? 5 : Math.min(LV - 1, Math.floor(v * LV))];
    to.moveTo(x + size, y);
    to.arc(x, y, size, 0, Math.PI * 2);
  }

  // grãos de areia: cinturão inclinado (os de dentro andam mais rápido) + poeira rente à superfície
  const ct = Math.cos(BELT_TILT), st = Math.sin(BELT_TILT);
  const cyw = Math.cos(BELT_YAW), syw = Math.sin(BELT_YAW);
  const grain = (sz, v) => {
    if (hidden()) return;
    const depth = Math.min(1, Math.max(0, (P[2] / 2 + 1) / 2));
    // passando na frente do planeta: mais forte, para o cinturão "cortar" o disco
    const over = P[2] > 0 && P[0] * P[0] + P[1] * P[1] < DISC * DISC ? 1.45 : 1;
    const b = Math.min(1, v * (0.35 + depth * 0.75) * over);
    const size = sz * px * P[3] * (0.8 + depth * 0.4);
    const x = P[0] * Rs, y = P[1] * Rs;
    path[b > 0.82 ? 11 : 6 + Math.min(LV - 1, Math.floor(b * LV))].rect(x - size / 2, y - size / 2, size, size);
  };
  for (let i = 0; i < BELT_N; i++) {
    const a = belt.a[i] + belt.w[i] * orbit;
    const r = belt.r[i] * push;
    const x = Math.cos(a) * r;
    let z = Math.sin(a) * r;
    let y = belt.h[i];
    const y1 = y * ct - z * st;
    z = y * st + z * ct;
    y = y1;
    view(x * cyw + z * syw, y, -x * syw + z * cyw, false);
    const sx = P[0] * cosRoll - P[1] * sinRoll;
    P[1] = P[0] * sinRoll + P[1] * cosRoll;
    P[0] = sx;
    grain(belt.sz[i], belt.lum[i]);
  }
  // poeira: gira com o planeta, um pouco atrás dele (a atmosfera arrasta)
  const c2 = Math.cos(rotY * 0.85), s2 = Math.sin(rotY * 0.85);
  for (let i = 0; i < HAZE_N; i++) {
    const hx = haze.xyz[i * 3] * push, hy = haze.xyz[i * 3 + 1] * push, hz = haze.xyz[i * 3 + 2] * push;
    view(hx * c2 + hz * s2, hy, -hx * s2 + hz * c2, false);
    grain(haze.sz[i], haze.lum[i] * 0.8);
  }
  for (let k = 0; k < 12; k++) { g.fillStyle = rgba(...tones[k]); g.fill(path[k]); }
}

const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));

// A linha de áudio: reta em silêncio; com voz, a forma de onda do microfone
// mais uma onda larga e lenta empurrada pelos graves. Com o ULTRON falando, uma
// onda sintética na cor secundária, no ritmo das palavras.
const LINE_PTS = 360;
const pts = new Float32Array(LINE_PTS);
let bassPhase = 0;

function drawLine() {
  const y0 = hud.lineY;
  const grow = bootStep(0.2, 1);                 // na abertura a linha cresce do meio para as pontas
  const x0 = hud.cx + (lane.x0 - hud.cx) * grow;
  const x1 = hud.cx + (lane.x1 - hud.cx) * grow;
  const len = x1 - x0;
  const { p, s } = colors;
  // teto: a onda nunca encosta no núcleo nem na legenda de baixo
  const cap = hud.cap;
  const ampMic = cap * 0.9 * audio.level;
  const ampBass = cap * 0.55 * audio.bass;
  const ampSpeak = cap * 0.7 * speakEnv;
  bassPhase += 0.04 + audio.bass * 0.12;

  // trilho e marcas da régua
  g.save();
  g.globalAlpha = Math.min(1, grow * 1.5);
  g.strokeStyle = rgba(p, 0.18);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x0 - 30, y0);
  g.lineTo(x1 + 30, y0);
  g.stroke();
  for (const tall of [false, true]) {
    g.strokeStyle = rgba(p, tall ? 0.3 : 0.12);
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      if ((i % 5 === 0) !== tall) continue;
      const x = x0 + (i / 40) * len;
      g.moveTo(x, y0 + 18);
      g.lineTo(x, y0 + (tall ? 26 : 22));
    }
    g.stroke();
  }

  const time = audio.time;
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
  g.globalCompositeOperation = 'lighter';
  g.beginPath();
  g.moveTo(x0, y0 + pts[0]);
  for (let i = 1; i < LINE_PTS; i++) g.lineTo(x0 + (i / (LINE_PTS - 1)) * len, y0 + pts[i]);
  // brilho largo (mais forte com graves), depois o fio
  g.strokeStyle = rgba(lineColor, 0.12 + audio.bass * 0.25);
  g.lineWidth = 8 + audio.bass * 14;
  g.lineJoin = 'round';
  g.stroke();
  g.strokeStyle = rgba(lineColor, 0.85);
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  g.lineWidth = 0.8;
  g.stroke();
  g.restore();
}

// Só mexe na página quando o valor muda (escrever o mesmo texto também custa um redesenho).
const put = (el, key, value) => { if (el[key] !== value) el[key] = value; };
let legendAt = 0;
let bassShown = '';
function updateLegend(now) {
  const bass = audio.bass.toFixed(3);
  if (bass !== bassShown) $('bass-fill').style.transform = `scaleX(${bassShown = bass})`;
  if (now - legendAt < 100) return;      // textos: 10 vezes por segundo
  legendAt = now;
  const on = vad.speaking;
  const db = audio.on ? `${Math.round(audio.bassDb)} dB` : '--';
  put($('bass-db'), 'textContent', db);
  put($('s-bass'), 'textContent', db);
  put($('s-floor'), 'textContent', audio.on ? `${Math.round(vad.floor)} dB` : '--');
  if (audio.on) {
    put($('s-vad'), 'textContent', on ? 'detectada' : (tts.busy() ? 'pausado (falando)' : 'aguardando'));
    put($('s-vad'), 'className', on ? 'ok' : '');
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
  // na abertura: Esc fecha, qualquer outra tecla pula a animação. (O atalho Ctrl+Alt+U
  // ainda apertado repete teclas: repetição e teclas de modificação não contam.)
  if (intro.running) {
    e.preventDefault();
    if (e.key === 'Escape') api.close();
    else if (!e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && e.key !== 'Shift') intro.skip();
    return;
  }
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
const intro = window.ULTRON_INTRO;
emptyLog();
syncButtons();
setStt('aguardando', '');
refreshStatus();
if (!prefs.mic) stopMic();
requestAnimationFrame(frame);
addEventListener('pointerdown', () => { if (intro.running) intro.skip(); });

// o olho abre onde o planeta está, um pouco maior que ele
function introScene() {
  readColors();
  return { cx: hud.cx, cy: hud.cy, r: hud.R * 0.98, p: colors.p, s: colors.s };
}

intro.play({
  theme: window.ULTRON_THEME.list.find((th) => th.id === window.ULTRON_THEME.current),
  scene: introScene,
  ready: api.shown(),
  reveal() {
    covered = false;
    $('ask').focus({ preventScroll: true });
  }
});
