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
   conteúdo entre a esquerda (identidade, Wallpaper, Cofre) e a direita (Painel,
   Tema, informações adicionais). Com mínimos iguais o grid deixa as duas iguais,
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
