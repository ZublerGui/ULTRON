const $ = (id) => document.getElementById(id);

/* ---- relógio: atualiza só na virada do minuto ---- */
const timeFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });

function tick() {
  const now = new Date();
  $('time').textContent = timeFmt.format(now);
  $('date').textContent = dateFmt.format(now).replace(/\./g, '').replace(' de ', ' ');
  setTimeout(tick, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
}
tick();

/* ---- CPU e RAM ---- */
const meters = {
  cpu: [$('cpu'), $('cpu-bar')],
  ram: [$('ram'), $('ram-bar')]
};

window.ultron.onStats((stats) => {
  for (const key in meters) {
    const [label, bar] = meters[key];
    label.textContent = stats[key] + '%';
    // scaleX não força novo layout da barra, só composição
    bar.style.transform = `scaleX(${stats[key] / 100})`;
  }
});

/* ---- status ao lado do nome ---- */
const orb = $('orb');
const status = $('status');
let statusTimer = null;

function setStatus(text, ms) {
  status.textContent = text;
  clearTimeout(statusTimer);
  if (ms) statusTimer = setTimeout(() => (status.textContent = 'Pronto'), ms);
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
  setStatus(VOICE[key]);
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

/* ---- cofre de senhas: botão à esquerda do símbolo da Central ---- */
const vaultBtn = $('vault-btn');
vaultBtn.addEventListener('click', () => window.ultron.toggleVault());
window.ultron.onVault((open) => {
  vaultBtn.setAttribute('aria-pressed', String(open));
  vaultBtn.title = open ? 'Fechar cofre de senhas' : 'Abrir cofre de senhas';
});

/* ---- Wallpaper Engine (Steam) ---- */
$('wall-btn').addEventListener('click', async () => {
  const ok = await window.ultron.openWallpaper().catch(() => false);
  if (!ok) setStatus('Wallpaper Engine não encontrado', 4000);
});

/* ---- temas: o botão Tema abre um seletor com todos os temas ---- */
const themeBtn = $('theme-btn');
const themeMenu = $('theme-menu');

function buildThemeMenu() {
  themeMenu.textContent = '';
  for (const t of window.ULTRON_THEME.list) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'theme-item';
    item.setAttribute('role', 'menuitemradio');
    item.dataset.themeId = t.id;
    // o emblema do próprio tema (o mesmo SVG da imagem ao lado do nome), parado
    const emblem = document.createElement('span');
    emblem.className = 'theme-item-emblem';
    emblem.setAttribute('aria-hidden', 'true');
    emblem.innerHTML = t.emblem;
    const label = document.createElement('span');
    label.textContent = t.name;
    item.append(emblem, label);
    item.addEventListener('click', () => {
      window.ULTRON_THEME.set(t.id);
      closeThemeMenu(true);
    });
    themeMenu.append(item);
  }
  markTheme();
}

function markTheme() {
  for (const item of themeMenu.children) {
    item.setAttribute('aria-checked', String(item.dataset.themeId === window.ULTRON_THEME.current));
  }
}

function openThemeMenu() {
  // (a posição, à esquerda do botão e na altura da barra, vem do CSS)
  themeMenu.hidden = false;
  themeBtn.setAttribute('aria-expanded', 'true');
  const sel = themeMenu.querySelector('[aria-checked="true"]') || themeMenu.firstElementChild;
  if (sel) sel.focus({ preventScroll: true });
}

function closeThemeMenu(focusBtn) {
  if (themeMenu.hidden) return;
  themeMenu.hidden = true;
  themeBtn.setAttribute('aria-expanded', 'false');
  if (focusBtn) themeBtn.focus({ preventScroll: true });
}

themeBtn.addEventListener('click', () => (themeMenu.hidden ? openThemeMenu() : closeThemeMenu()));
themeMenu.addEventListener('keydown', (e) => {
  const items = [...themeMenu.children];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') items[(i + 1) % items.length].focus();
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length].focus();
  else return;
  e.preventDefault();
});
document.addEventListener('pointerdown', (e) => {
  if (!themeMenu.contains(e.target) && !themeBtn.contains(e.target)) closeThemeMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !themeMenu.hidden) closeThemeMenu(true);
});
window.addEventListener('blur', () => closeThemeMenu());
document.addEventListener('ultron:theme', markTheme);
buildThemeMenu();

/* ---- símbolo da Central no centro exato da barra ----
   As duas laterais do grid usam o mesmo mínimo (--side): a maior largura de
   conteúdo entre a esquerda (identidade + Tema + Cofre) e a direita (Wallpaper,
   Painel, CPU, RAM, relógio). Com mínimos iguais o grid deixa as duas iguais,
   então o símbolo fica no meio em qualquer largura de tela. Remede quando qualquer lado muda (fonte, status, tema). */
const barEl = document.querySelector('.bar');
const sideL = document.querySelector('.side-l');
const whoEl = document.querySelector('.who');
const toolsEl = document.querySelector('.tools');
const sysEl = document.querySelector('.sys');

function outerWidth(el) {
  const cs = getComputedStyle(el);
  return el.getBoundingClientRect().width + parseFloat(cs.marginLeft) + parseFloat(cs.marginRight);
}

function fitSides() {
  const gap = parseFloat(getComputedStyle(sideL).columnGap) || 0;
  const left = outerWidth(whoEl) + gap + outerWidth(toolsEl);
  const side = Math.ceil(Math.max(left, outerWidth(sysEl)));
  barEl.style.setProperty('--side', `${side}px`);
}

const sideWatch = new ResizeObserver(fitSides);
for (const el of [whoEl, toolsEl, sysEl]) sideWatch.observe(el);
fitSides();
