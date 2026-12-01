const $ = (id) => document.getElementById(id);

// O main diz se a janela está com acrylic ou com o vidro simulado.
document.documentElement.dataset.mode =
  new URLSearchParams(location.search).get('mode') || 'acrylic';

/* ---- relógio ---- */
const dateFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });

function tick() {
  const now = new Date();
  $('time').textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  $('date').textContent = dateFmt.format(now).replace(/\./g, '').replace(' de ', ' ');
}
tick();
setInterval(tick, 1000);

/* ---- CPU e RAM ---- */
window.jarvis.onStats(({ cpu, ram }) => {
  $('cpu').textContent = cpu + '%';
  $('ram').textContent = ram + '%';
  $('cpu-bar').style.width = cpu + '%';
  $('ram-bar').style.width = ram + '%';
});

/* ---- comando ---- */
const input = $('cmd');
const orb = $('orb');
let statusTimer = null;

function setStatus(text, ms) {
  $('status').textContent = text;
  clearTimeout(statusTimer);
  if (ms) statusTimer = setTimeout(() => ($('status').textContent = 'Pronto'), ms);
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
    const res = await window.jarvis.submit(text);
    setStatus(res.message, 4000);
  } catch {
    setStatus('Algo deu errado', 4000);
  } finally {
    orb.dataset.state = '';
  }
});

window.jarvis.onFocusInput(() => input.focus());
