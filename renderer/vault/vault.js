'use strict';
/* global ICONS, icon */

const $ = (id) => document.getElementById(id);
const api = window.vault;

// Ícones a mais do cofre (constantes do app, seguros para innerHTML).
Object.assign(ICONS, {
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeOff: '<path d="M4 4l16 16M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.6 7.4C4.1 9 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.1-1M10 10a2.8 2.8 0 0 0 4 4"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  key: '<circle cx="7.5" cy="15.5" r="4"/><path d="M10.3 12.7L19 4M16 7l2.5 2.5M14 9l2 2"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  note: '<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h7M9 16h5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  unlock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.7-1.5"/>'
});

const TYPES = {
  password: { label: 'Senha', icon: 'key' },
  username: { label: 'Usuário', icon: 'user' },
  email: { label: 'E-mail', icon: 'mail' },
  url: { label: 'URL', icon: 'link' },
  text: { label: 'Nota', icon: 'note' }
};

function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.');
  const n = document.createElement(tag || 'div');
  if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'text') n.textContent = v;
    else if (k === 'value') n.value = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid);
  return n;
}

function iconBtn(name, title, onclick, cls = 'sm') {
  return h(`button.icon-btn.${cls}`, { type: 'button', title, 'aria-label': title, onclick }, icon(name));
}

async function call(fn, ...args) {
  const r = await fn(...args);
  if (!r || !r.ok) throw new Error(r?.error || 'Falha inesperada');
  return r.data;
}

let toastTimer = null;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

const fmtWhen = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const state = { exists: false, entries: [], sel: null, editing: null, revealed: new Map() };

/* =============== bloqueio =============== */
function showLock(info) {
  state.entries = [];
  state.sel = null;
  state.editing = null;
  state.revealed.clear();
  // nada decifrado fica no DOM enquanto o cofre está bloqueado
  $('entries').replaceChildren();
  $('detail').replaceChildren();
  $('detail-actions').replaceChildren();
  $('count').textContent = '';
  $('vault-view').hidden = true;
  $('search-wrap').hidden = true;
  $('new').hidden = true;
  $('lock').hidden = true;
  $('lock-view').hidden = false;
  $('search').value = '';

  const first = !state.exists;
  $('lock-title').textContent = first ? 'Criar cofre' : 'Cofre bloqueado';
  $('lock-text').textContent = first
    ? 'Escolha uma senha mestra. Ela abre o cofre e é a chave que criptografa tudo o que você guardar aqui.'
    : 'Digite a senha mestra para abrir o cofre.';
  $('master2').hidden = !first;
  $('unlock').textContent = first ? 'Criar cofre' : 'Desbloquear';
  $('lock-hint').textContent = first
    ? `Mínimo de 8 caracteres. A senha mestra não fica salva em lugar nenhum: se esquecer, os dados não podem ser recuperados. O cofre se bloqueia sozinho após ${info?.autoLockMin || 5} min sem uso e ao fechar a janela.`
    : `Bloqueio automático após ${info?.autoLockMin || 5} min sem uso, ao fechar a janela ou ao bloquear o Windows.`;
  $('lock-error').textContent = info?.error || '';
  $('master').value = '';
  $('master2').value = '';
  setTimeout(() => $('master').focus(), 30);
}

async function submitLock(e) {
  e.preventDefault();
  const pass = $('master').value;
  const err = $('lock-error');
  err.textContent = '';
  if (!state.exists && pass !== $('master2').value) { err.textContent = 'As senhas não conferem'; return; }
  $('unlock').disabled = true;
  try {
    await call(state.exists ? api.unlock : api.setup, pass);
    state.exists = true;
    $('master').value = '';
    $('master2').value = '';
    await showVault();
  } catch (ex) {
    err.textContent = ex.message;
    $('master').select();
  } finally {
    $('unlock').disabled = false;
  }
}

/* =============== desbloqueado =============== */
async function showVault() {
  $('lock-view').hidden = true;
  $('vault-view').hidden = false;
  $('search-wrap').hidden = false;
  $('new').hidden = false;
  $('lock').hidden = false;
  await reload();
  renderDetail();
}

async function reload() {
  state.entries = await call(api.list);
  if (state.sel && !state.entries.some((e) => e.id === state.sel)) state.sel = null;
  renderList();
}

function subtitle(e) {
  const f = e.fields.find((x) => x.type === 'username' && x.value)
    || e.fields.find((x) => x.type === 'email' && x.value)
    || e.fields.find((x) => x.type === 'url' && x.value);
  if (f) return f.value;
  const n = e.fields.length;
  return n ? `${n} ${n === 1 ? 'campo' : 'campos'}` : 'sem campos';
}

function matches(e, q) {
  if (!q) return true;
  if (fold(e.title).includes(q)) return true;
  return e.fields.some((f) => f.type !== 'password' && (fold(f.value).includes(q) || fold(f.label).includes(q)));
}

function renderList() {
  const q = fold($('search').value.trim());
  const list = state.entries.filter((e) => matches(e, q));
  const ul = $('entries');
  ul.replaceChildren();
  const total = state.entries.length;
  $('count').textContent = q ? `${list.length} de ${total}` : `${total} ${total === 1 ? 'entrada' : 'entradas'}`;

  if (!list.length) {
    ul.append(h('li.muted', { text: total ? 'Nada encontrado.' : 'Nenhuma entrada ainda. Use + para criar.' }));
    return;
  }
  for (const e of list) {
    ul.append(h(`li.item.entry${e.id === state.sel ? '.sel' : ''}`, {
      'data-id': e.id,
      tabindex: '0',
      onclick: () => select(e.id),
      onkeydown: (ev) => { if (ev.key === 'Enter') select(e.id); }
    },
    h('span.e-ico', { text: (e.title.trim()[0] || '?').toUpperCase() }),
    h('span.e-txt', null, h('b', { text: e.title }), h('span', { text: subtitle(e) }))));
  }
}

async function select(id) {
  if (state.editing && !(await leaveEditor())) return;
  state.sel = id;
  state.revealed.clear();
  renderList();
  renderDetail();
}

function current() {
  return state.entries.find((e) => e.id === state.sel) || null;
}

function setHead(title, sub, actions = []) {
  $('detail-title').textContent = title;
  $('detail-sub').textContent = sub || '';
  $('detail-actions').replaceChildren(...actions);
}

function renderDetail() {
  if (state.editing) return renderEditor();
  const box = $('detail');
  const e = current();
  if (!e) {
    setHead('Detalhes', '');
    box.replaceChildren(h('div.empty', null,
      h('p', { text: state.entries.length ? 'Escolha uma entrada na lista.' : 'Guarde aqui senhas, usuários, e-mails e endereços.' }),
      h('button.chip', { type: 'button', text: 'Nova entrada', onclick: () => openEditor(null) })));
    return;
  }

  setHead(e.title, '', [
    iconBtn('edit', 'Editar', () => openEditor(e.id)),
    iconBtn('trash', 'Excluir', () => askDelete(e))
  ]);
  $('detail-actions').children[0].id = 'edit';
  $('detail-actions').children[1].id = 'delete';

  const rows = e.fields.map((f) => {
    const t = TYPES[f.type];
    const secret = f.type === 'password';
    const shown = secret ? state.revealed.get(f.id) : f.value;
    const val = h(`span.f-val${secret && shown == null ? '.secret' : ''}${!f.filled ? '.empty-val' : ''}`, {
      text: !f.filled ? 'vazio' : (shown ?? '••••••••••')
    });
    const acts = h('div.f-acts');
    if (secret && f.filled) {
      acts.append(iconBtn(shown == null ? 'eye' : 'eyeOff', shown == null ? 'Mostrar' : 'Ocultar', () => toggleReveal(e.id, f.id), 'sm.reveal'));
    }
    if (f.type === 'url' && f.filled) acts.append(iconBtn('external', 'Abrir no navegador', () => openUrl(e.id, f.id), 'sm.open'));
    if (f.filled) acts.append(iconBtn('copy', `Copiar ${(f.label || t.label).toLowerCase()}`, () => copy(e.id, f.id, f.label || t.label), 'sm.copy'));
    return h('div.d-field', { 'data-type': f.type, 'data-field': f.id },
      icon(t.icon),
      h('div.f-txt', null, h('span.f-label', { text: f.label || t.label }), val),
      acts);
  });

  box.replaceChildren(
    rows.length ? h('div.d-fields', null, rows) : h('p.muted', { text: 'Esta entrada não tem campos. Use Editar para adicionar.' }),
    e.updated && h('p.d-meta', { text: `Atualizada em ${fmtWhen.format(e.updated)}` })
  );
}

async function toggleReveal(id, fieldId) {
  try {
    if (state.revealed.has(fieldId)) state.revealed.delete(fieldId);
    else state.revealed.set(fieldId, await call(api.reveal, id, fieldId));
    renderDetail();
  } catch (ex) { toast(ex.message); }
}

async function copy(id, fieldId, label) {
  try {
    const secs = await call(api.copy, id, fieldId);
    toast(`${label} copiado. A área de transferência será limpa em ${secs} s.`);
  } catch (ex) { toast(ex.message); }
}

async function openUrl(id, fieldId) {
  try { await call(api.openUrl, id, fieldId); } catch (ex) { toast(ex.message); }
}

/* =============== criar / editar =============== */
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

async function openEditor(id) {
  try {
    const full = id ? await call(api.get, id) : null;
    state.editing = full
      ? { id: full.id, title: full.title, fields: full.fields.map((f) => ({ ...f })), dirty: false }
      : { id: null, title: '', fields: [{ id: newId(), type: 'username', label: '', value: '' }, { id: newId(), type: 'password', label: '', value: '' }], dirty: false };
    renderEditor();
    $('ed-title').focus();   // já está no DOM: foco imediato (com atraso roubaria o foco de quem já digita)
  } catch (ex) { toast(ex.message); }
}

function genPassword(len = 20) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_=+?';
  const out = [];
  const buf = new Uint32Array(1);
  while (out.length < len) {
    crypto.getRandomValues(buf);
    // descarta o resto para não enviesar a distribuição
    if (buf[0] >= Math.floor(2 ** 32 / chars.length) * chars.length) continue;
    out.push(chars[buf[0] % chars.length]);
  }
  return out.join('');
}

function renderEditor() {
  const ed = state.editing;
  setHead(ed.id ? 'Editar entrada' : 'Nova entrada', '');
  const mark = () => { ed.dirty = true; };

  const rows = ed.fields.map((f, i) => {
    const t = TYPES[f.type];
    const secret = f.type === 'password';
    const valIn = h('input', {
      type: secret ? 'password' : 'text',
      class: 'ed-val',
      value: f.value,
      placeholder: t.label,
      maxlength: '4000',
      spellcheck: 'false',
      'aria-label': `Valor de ${f.label || t.label}`,
      oninput: (e) => { f.value = e.target.value; mark(); }
    });
    const acts = h('div.f-acts');
    if (secret) {
      acts.append(
        iconBtn('eye', 'Mostrar/ocultar', (e) => {
          valIn.type = valIn.type === 'password' ? 'text' : 'password';
          e.currentTarget.classList.toggle('on', valIn.type === 'text');
        }, 'sm.reveal'),
        iconBtn('dice', 'Gerar senha forte', () => { f.value = valIn.value = genPassword(); mark(); }, 'sm.gen'));
    }
    acts.append(iconBtn('trash', 'Remover campo', () => { ed.fields.splice(i, 1); mark(); renderEditor(); }, 'sm.del-field'));
    return h('div.ed-field', { 'data-type': f.type },
      icon(t.icon),
      h('input', {
        type: 'text',
        class: 'ed-label',
        value: f.label,
        placeholder: t.label,
        maxlength: '60',
        spellcheck: 'false',
        'aria-label': 'Nome do campo',
        oninput: (e) => { f.label = e.target.value; mark(); }
      }),
      valIn,
      acts);
  });

  const add = h('div.add-fields', null, h('span.mini', { text: 'Adicionar campo' }),
    Object.entries(TYPES).map(([type, t]) => h('button.chip', {
      type: 'button',
      'data-add': type,
      onclick: () => {
        ed.fields.push({ id: newId(), type, label: '', value: '' });
        mark();
        renderEditor();
        const ins = $('detail').querySelectorAll('.ed-val');
        ins[ins.length - 1]?.focus();
      }
    }, icon(t.icon), t.label)));

  const form = h('form.editor', { id: 'editor', autocomplete: 'off', onsubmit: saveEditor },
    h('input', {
      type: 'text',
      id: 'ed-title',
      class: 'title-in',
      value: ed.title,
      placeholder: 'Nome (ex.: Banco, Gmail, Netflix)',
      maxlength: '120',
      spellcheck: 'false',
      'aria-label': 'Nome da entrada',
      oninput: (e) => { ed.title = e.target.value; mark(); }
    }),
    rows,
    add,
    h('p.form-error', { id: 'ed-error' }),
    h('div.ed-actions', null,
      h('button.btn', { type: 'button', id: 'ed-cancel', text: 'Cancelar', onclick: () => closeEditor() }),
      h('button.btn.primary', { type: 'submit', id: 'ed-save', text: 'Salvar' })));

  $('detail').replaceChildren(form);
}

async function saveEditor(e) {
  e.preventDefault();
  const ed = state.editing;
  const err = $('ed-error');
  if (!ed.title.trim()) { err.textContent = 'Dê um nome para a entrada'; $('ed-title').focus(); return; }
  try {
    const saved = await call(api.save, { id: ed.id, title: ed.title, fields: ed.fields });
    state.editing = null;
    state.sel = saved.id;
    state.revealed.clear();
    await reload();
    renderDetail();
    toast('Entrada salva');
  } catch (ex) { err.textContent = ex.message; }
}

function closeEditor() {
  state.editing = null;
  renderDetail();
}

// Trocar de entrada no meio de uma edição com mudanças pede confirmação (na própria interface).
function leaveEditor() {
  if (!state.editing?.dirty) { state.editing = null; return Promise.resolve(true); }
  return confirmBox('Descartar alterações', 'Há alterações não salvas nesta entrada. Descartar?', 'Descartar')
    .then((ok) => { if (ok) state.editing = null; return ok; });
}

/* =============== confirmação (dentro da interface, nada de alert) =============== */
let confirmResolve = null;
function confirmBox(title, text, okLabel) {
  const d = $('confirm');
  d.querySelector('h2').textContent = title;
  $('confirm-text').textContent = text;
  $('confirm-ok').textContent = okLabel;
  if (!d.open) d.showModal();
  setTimeout(() => $('confirm-cancel').focus(), 20);
  return new Promise((resolve) => { confirmResolve = resolve; });
}
function settleConfirm(ok) {
  const d = $('confirm');
  if (d.open) d.close();
  const r = confirmResolve;
  confirmResolve = null;
  if (r) r(ok);
}

async function askDelete(e) {
  if (!(await confirmBox('Excluir entrada', `Excluir "${e.title}" do cofre? Isso não pode ser desfeito.`, 'Excluir'))) return;
  try {
    await call(api.remove, e.id);
    state.sel = null;
    state.revealed.clear();
    await reload();
    renderDetail();
    toast('Entrada excluída');
  } catch (ex) { toast(ex.message); }
}

/* =============== início =============== */
async function init() {
  $('new').append(icon('plus'));
  $('lock').append(icon('lock'));
  $('close').append(icon('close'));

  $('close').addEventListener('click', () => api.close());
  $('lock').addEventListener('click', () => call(api.lock).catch(() => {}).then(start));
  $('new').addEventListener('click', async () => {
    if (state.editing && !(await leaveEditor())) return;
    state.sel = null;
    renderList();
    openEditor(null);
  });
  $('search').addEventListener('input', renderList);
  $('lock-form').addEventListener('submit', submitLock);
  $('confirm-ok').addEventListener('click', () => settleConfirm(true));
  $('confirm-cancel').addEventListener('click', () => settleConfirm(false));
  $('confirm').addEventListener('close', () => settleConfirm(false));

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('confirm').open) return;
    if (state.editing) { e.preventDefault(); leaveEditor().then((ok) => ok && renderDetail()); return; }
    if (document.activeElement === $('search') && $('search').value) { $('search').value = ''; renderList(); return; }
    api.close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 'f' && !$('search-wrap').hidden) { e.preventDefault(); $('search').focus(); }
  });

  // Uso do cofre adia o bloqueio automático (com folga: no máximo um aviso a cada 15 s).
  let lastPing = 0;
  const ping = () => { const n = Date.now(); if (n - lastPing > 15000) { lastPing = n; api.activity(); } };
  for (const ev of ['keydown', 'mousedown', 'mousemove', 'wheel']) document.addEventListener(ev, ping, { passive: true });

  api.onLocked(() => {
    if ($('confirm').open) settleConfirm(false);
    start('O cofre foi bloqueado por segurança.');
  });

  await start();
}

async function start(msg) {
  const info = await call(api.status).catch(() => ({ exists: false, unlocked: false }));
  state.exists = info.exists;
  if (info.unlocked) await showVault();
  else showLock({ ...info, error: typeof msg === 'string' ? msg : '' });
}

init();
