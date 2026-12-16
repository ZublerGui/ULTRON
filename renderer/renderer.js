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

/* ---- comando ---- */
const input = $('cmd');
const orb = $('orb');
const status = $('status');
let statusTimer = null;

function setStatus(text, ms) {
  status.textContent = text;
  clearTimeout(statusTimer);
  if (ms) statusTimer = setTimeout(() => (status.textContent = 'Pronto'), ms);
}

input.addEventListener('keydown', async (e) => {
  if (e.key === 'Escape') return input.blur();
  if (e.key !== 'Enter') return;

  const text = input.value.trim();
  if (!text) return;
  input.value = '';

  orb.dataset.state = 'busy';
  setStatus('Pensando…');
  try {
    const res = await window.ultron.submit(text);
    setStatus(res.message, 4000);
  } catch {
    setStatus('Algo deu errado', 4000);
  } finally {
    orb.dataset.state = '';
  }
});

window.ultron.onFocusInput(() => input.focus());

/* ---- painel: só abre por aqui (ou pela bandeja) ---- */
const dashBtn = $('dash-btn');
dashBtn.addEventListener('click', () => window.ultron.toggleDashboard());
window.ultron.onDashboard((open) => {
  dashBtn.setAttribute('aria-pressed', String(open));
  dashBtn.title = open ? 'Fechar painel' : 'Abrir painel';
});

/* ---- cofre de senhas: botão ao lado do nome ---- */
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
