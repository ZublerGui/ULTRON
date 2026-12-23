const $ = (id) => document.getElementById(id);

/* ---- informações adicionais: hora e dia ("SEG, 21 DEZ"), na virada do minuto ---- */
const timeFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });

function tick() {
  const now = new Date();
  $('time').textContent = timeFmt.format(now);
  // "seg., 21 de dez." -> "SEG, 21 DEZ"
  $('date').textContent = dateFmt.format(now).replace(/\./g, '').replace(' de ', ' ').toUpperCase();
  setTimeout(tick, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
}
tick();

/* ---- status ao lado do nome ---- */
const orb = $('orb');
const status = $('status');
let statusTimer = null;
let restStatus = 'Pronto';     // o que volta depois de um aviso passageiro: "Pronto" ou o que a Central está fazendo

function setStatus(text, ms) {
  status.textContent = text;
  clearTimeout(statusTimer);
  if (ms) statusTimer = setTimeout(() => (status.textContent = restStatus), ms);
}

/* ---- Central ULTRON: o símbolo no centro da barra (ou Ctrl+Alt+U) ---- */
const centralBtn = $('central-btn');
centralBtn.addEventListener('click', () => window.ultron.toggleCentral());
window.ultron.onCentral((open) => {
  centralBtn.setAttribute('aria-pressed', String(open));
  centralBtn.title = open ? 'Fechar Central ULTRON (Ctrl+Alt+U)' : 'Abrir Central ULTRON (Ctrl+Alt+U)';
});

// O que a Central está fazendo aparece no status da barra.
const VOICE = {
  idle: 'Pronto',
  listening: 'Ouvindo',
  voice: 'Voz detectada',
  transcribing: 'Transcrevendo…',
  thinking: 'Pensando…',
  speaking: 'Falando…'
};
window.ultron.onVoice((state) => {
  const key = VOICE[state] ? state : 'idle';
  restStatus = VOICE[key];
  setStatus(restStatus);
  centralBtn.dataset.voice = key;
  orb.dataset.state = key === 'thinking' || key === 'transcribing' ? 'busy' : '';
});

/* ---- painel: só abre por aqui (ou pela bandeja) ---- */
const dashBtn = $('dash-btn');
dashBtn.addEventListener('click', () => window.ultron.toggleDashboard());
window.ultron.onDashboard((open) => {
  dashBtn.setAttribute('aria-pressed', String(open));
  dashBtn.title = open ? 'Fechar painel' : 'Abrir painel';
});

/* ---- cofre de senhas: à esquerda, depois do Wallpaper ---- */
const vaultBtn = $('vault-btn');
vaultBtn.addEventListener('click', () => window.ultron.toggleVault());
window.ultron.onVault((open) => {
  vaultBtn.setAttribute('aria-pressed', String(open));
  vaultBtn.title = open ? 'Fechar cofre de senhas' : 'Abrir cofre de senhas';
});

/* ---- Wallpaper Engine (Steam) ---- */
$('wall-btn').addEventListener('click', async () => {
  const ok = await window.ultron.openWallpaper().catch(() => false);
  // curto: o status cabe entre o nome e o botão Wallpaper
  if (!ok) setStatus('Sem Wallpaper', 4000);
});

/* ---- pasta Área de Trabalho ---- */
$('desk-btn').addEventListener('click', async () => {
  const ok = await window.ultron.openDesktop().catch(() => false);
  if (!ok) setStatus('Sem Desktop', 4000);
});

/* ---- WhatsApp Desktop ---- */
$('wa-btn').addEventListener('click', async () => {
  const ok = await window.ultron.openWhatsApp().catch(() => false);
  if (!ok) setStatus('Sem WhatsApp', 4000);
});

/* ---- botões reservados para funções futuras ---- */
for (const id of ['slot-l-btn', 'slot-r-btn']) {
  $(id).addEventListener('click', () => setStatus('Em breve', 2500));
}

/* ---- temas: o botão Tema se abre no lugar e vira a fileira de olhos ----
   Um olho por tema (themes.js); clicar troca na hora e a fileira fecha. Fecha
   também com Esc, clicando fora ou trocando de janela. A roda do mouse em cima
   do botão passa para o próximo tema ou volta ao anterior, sem abrir nada. */
const themeSwitch = $('theme-switch');
const themeBtn = $('theme-btn');
const themeRail = $('theme-rail');
let themeCloseTimer = null;
let themeBtnW = 0;      // largura do botão fechado
let themesOpenedAt = 0;

for (const [i, t] of window.ULTRON_THEME.list.entries()) {
  const dot = document.createElement('button');
  dot.type = 'button';
  dot.className = 'theme-dot';
  dot.title = t.name;
  dot.dataset.themeId = t.id;
  dot.setAttribute('role', 'radio');
  dot.setAttribute('aria-label', t.name);
  dot.style.setProperty('--i', i);
  dot.style.setProperty('--dot', t.bar['--primary']);
  const eye = document.createElement('span');
  eye.className = 'eye-dot';
  eye.setAttribute('aria-hidden', 'true');
  eye.innerHTML = t.emblem;
  dot.append(eye);
  dot.addEventListener('click', (e) => {
    // a fileira nasce embaixo do mouse: o segundo clique de um clique duplo no botão
    // Tema cairia num olho sem querer (pelo teclado, detail é 0)
    if (e.detail > 1 || (e.detail && performance.now() - themesOpenedAt < 300)) return;
    pickTheme(t);
    // um instante para ver o traço mudar de olho antes de fechar
    themeCloseTimer = setTimeout(() => closeThemes(true), 260);
  });
  dot.addEventListener('pointerenter', () => setStatus(t.name, 1600));
  themeRail.append(dot);
}
const themeDots = [...themeRail.children];

function markTheme() {
  for (const d of themeDots) {
    const on = d.dataset.themeId === window.ULTRON_THEME.current;
    d.setAttribute('aria-checked', String(on));
    d.tabIndex = on ? 0 : -1;
  }
}

function pickTheme(t) {
  if (t.id !== window.ULTRON_THEME.current) window.ULTRON_THEME.set(t.id);
  setStatus(t.name, 1600);
}

function stepTheme(dir) {
  const list = window.ULTRON_THEME.list;
  const i = list.findIndex((t) => t.id === window.ULTRON_THEME.current);
  pickTheme(list[(i + dir + list.length) % list.length]);
}

const themesOpen = () => themeSwitch.classList.contains('open');

function openThemes() {
  clearTimeout(themeCloseTimer);
  // a largura sai da medida atual do botão para a da fileira (os dois em px, para deslizar)
  if (!themeSwitch.style.getPropertyValue('--w')) themeBtnW = themeBtn.getBoundingClientRect().width;
  themeSwitch.style.setProperty('--w', `${themeBtnW}px`);
  void themeSwitch.offsetWidth;
  themeSwitch.style.setProperty('--w', `${themeRail.offsetWidth}px`);
  themeSwitch.classList.add('open');
  themesOpenedAt = performance.now();
  themeRail.inert = false;
  themeBtn.setAttribute('aria-expanded', 'true');
  const sel = themeDots.find((d) => d.getAttribute('aria-checked') === 'true') || themeDots[0];
  sel.focus({ preventScroll: true });
}

function closeThemes(focusBtn) {
  clearTimeout(themeCloseTimer);
  if (!themesOpen()) return;
  themeSwitch.style.setProperty('--w', `${themeBtnW}px`);
  themeSwitch.classList.remove('open');
  themeRail.inert = true;
  themeBtn.setAttribute('aria-expanded', 'false');
  if (focusBtn) themeBtn.focus({ preventScroll: true });
}

themeBtn.addEventListener('click', openThemes);
// fechado e parado: a largura volta a ser a natural do botão
themeSwitch.addEventListener('transitionend', (e) => {
  if (e.target === themeSwitch && !themesOpen()) themeSwitch.style.removeProperty('--w');
});
themeRail.addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  stepTheme(step);
  themeDots.find((d) => d.tabIndex === 0).focus({ preventScroll: true });
});
let lastWheel = 0;
let lastStep = 0;
let padGesture = false;
themeSwitch.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!e.deltaY) return;
  // Um tema por vez. A roda de um mouse anda em cliques (múltiplos de 120): cada um conta.
  // O touchpad manda dezenas de eventos num gesto só, com inércia: o gesto inteiro conta
  // uma vez, e só uma pausa começa outro.
  const paused = e.timeStamp - lastWheel >= 180;
  if (paused) padGesture = false;
  const notch = !padGesture && e.wheelDeltaY % 120 === 0;   // no meio de um gesto um 120 é coincidência
  if (!notch) padGesture = true;
  const fresh = notch ? e.timeStamp - lastStep >= 90 : paused;
  lastWheel = e.timeStamp;
  if (!fresh) return;
  lastStep = e.timeStamp;
  stepTheme(e.deltaY > 0 ? 1 : -1);
}, { passive: false });
document.addEventListener('pointerdown', (e) => { if (!themeSwitch.contains(e.target)) closeThemes(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeThemes(true); });
window.addEventListener('blur', () => closeThemes());
document.addEventListener('ultron:theme', markTheme);
markTheme();

/* ---- símbolo da Central no centro exato da barra ----
   As duas laterais do grid usam o mesmo mínimo (--side): a maior largura de
   conteúdo entre a esquerda (identidade e botões) e a direita (botões e
   informações adicionais). Com mínimos iguais o grid deixa as duas iguais,
   então o símbolo fica no meio em qualquer largura de tela. Remede quando
   qualquer grupo muda (fonte, tema). */
const barEl = document.querySelector('.bar');
const sides = [...document.querySelectorAll('.side')];

function outerWidth(el) {
  const cs = getComputedStyle(el);
  return el.getBoundingClientRect().width + parseFloat(cs.marginLeft) + parseFloat(cs.marginRight);
}

function sideWidth(side) {
  const kids = [...side.children];
  const gap = parseFloat(getComputedStyle(side).columnGap) || 0;
  return kids.reduce((sum, el) => sum + outerWidth(el), 0) + gap * Math.max(0, kids.length - 1);
}

function fitSides() {
  const side = Math.ceil(Math.max(...sides.map(sideWidth)));
  barEl.style.setProperty('--side', `${side}px`);
}

const sideWatch = new ResizeObserver(fitSides);
for (const side of sides) for (const el of side.children) sideWatch.observe(el);
fitSides();
