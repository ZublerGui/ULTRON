// Tudo o que o painel guarda: configurações, marcações do calendário e tarefas.
// Um arquivo JSON em userData. O token do GitHub vai criptografado pelo Windows
// (DPAPI, via safeStorage) e nunca é devolvido para a interface.
const { app, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');

const file = () => path.join(app.getPath('userData'), 'dashboard.json');
let data = null;

function load() {
  if (data) return data;
  try { data = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { data = {}; }
  if (!data.settings || typeof data.settings !== 'object') data.settings = {};
  if (!data.events || typeof data.events !== 'object') data.events = {};
  if (!Array.isArray(data.tasks)) data.tasks = [];
  return data;
}

// Grava num temporário e renomeia: um travamento no meio nunca corrompe o arquivo.
function save() {
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file());
}

const str = (v, max) => String(v ?? '').slice(0, max);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

function cleanEvents(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const [day, list] of Object.entries(input).slice(0, 3000)) {
    if (!DAY.test(day) || !Array.isArray(list)) continue;
    const items = list.slice(0, 50).map((e) => ({
      id: str(e?.id, 40),
      time: TIME.test(e?.time) ? e.time : '',
      text: str(e?.text, 200).trim()
    })).filter((e) => e.text);
    if (items.length) out[day] = items;
  }
  return out;
}

function cleanTasks(input) {
  return (Array.isArray(input) ? input : []).slice(0, 300).map((t) => ({
    id: str(t?.id, 40),
    text: str(t?.text, 200).trim(),
    done: !!t?.done
  })).filter((t) => t.text);
}

function cleanCity(c) {
  if (!c) return null;
  const lat = Number(c.lat);
  const lon = Number(c.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error('Cidade inválida');
  return { name: str(c.name, 80), admin: str(c.admin, 80), country: str(c.country, 80), lat, lon };
}

function publicSettings() {
  const s = load().settings;
  return { city: s.city || null, githubUser: s.githubUser || '', hasToken: !!s.githubToken };
}

// Só mexe no que veio: { city }, { githubUser }, { githubToken: 'xxx' | null }.
function saveSettings(input = {}) {
  const s = load().settings;
  if ('city' in input) s.city = cleanCity(input.city);
  if ('githubUser' in input) {
    const user = str(input.githubUser, 40).trim().replace(/^@/, '');
    if (user && !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(user)) throw new Error('Usuário do GitHub inválido');
    s.githubUser = user;
  }
  if (input.githubToken === null) {
    delete s.githubToken;
  } else if (typeof input.githubToken === 'string' && input.githubToken.trim()) {
    const token = input.githubToken.trim();
    if (!/^[A-Za-z0-9_]{20,255}$/.test(token)) throw new Error('Token do GitHub com formato inválido');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Criptografia do Windows indisponível: o token não foi salvo');
    s.githubToken = safeStorage.encryptString(token).toString('base64');
  }
  save();
  return publicSettings();
}

function getToken() {
  const enc = load().settings.githubToken;
  if (!enc) return null;
  try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch { return null; }
}

function saveEvents(events) {
  load().events = cleanEvents(events);
  save();
  return data.events;
}

function saveTasks(tasks) {
  load().tasks = cleanTasks(tasks);
  save();
  return data.tasks;
}

module.exports = { load, publicSettings, saveSettings, getToken, saveEvents, saveTasks };
