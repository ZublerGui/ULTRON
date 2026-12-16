// Cofre de senhas: um único arquivo em userData (por usuário do Windows), sempre
// criptografado. Nada em texto puro vai para o disco.
//
// - Chave: scrypt(senha mestra, sal aleatório de 16 bytes) → 32 bytes (AES-256).
// - Dados: AES-256-GCM com IV novo de 12 bytes a cada gravação. A tag do GCM
//   autentica o conteúdo: senha errada ou arquivo adulterado = falha ao abrir.
// - A senha mestra nunca é gravada. A chave só existe na memória do processo
//   principal enquanto o cofre está desbloqueado e é zerada ao bloquear.
const { app } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const KDF = { N: 2 ** 16, r: 8, p: 1 };      // ~64 MB de memória por tentativa: caro para força bruta
const MAXMEM = 160 * 1024 * 1024;

const file = () => path.join(app.getPath('userData'), 'vault.json');

let key = null;       // Buffer de 32 bytes enquanto desbloqueado
let header = null;    // { v, kdf: { alg, N, r, p, salt } }
let entries = null;   // dados decifrados (só em memória)
let epoch = 0;        // muda a cada bloqueio: um desbloqueio que termina depois dele é descartado

function exists() {
  try { return fs.statSync(file()).size > 0; } catch { return false; }
}

const isUnlocked = () => !!key;

function derive(password, salt, { N, r, p }) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(String(password).normalize('NFC'), salt, 32, { N, r, p, maxmem: MAXMEM },
      (err, k) => (err ? reject(err) : resolve(k)));
  });
}

function encrypt(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const aad = Buffer.from(JSON.stringify(header));
  c.setAAD(aad);   // o cabeçalho (parâmetros do scrypt) também fica protegido contra adulteração
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return { ...header, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') };
}

function decrypt(blob, k) {
  const head = { v: blob.v, kdf: blob.kdf };
  const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(blob.iv, 'base64'));
  d.setAAD(Buffer.from(JSON.stringify(head)));
  d.setAuthTag(Buffer.from(blob.tag, 'base64'));
  const pt = Buffer.concat([d.update(Buffer.from(blob.ct, 'base64')), d.final()]);
  return JSON.parse(pt.toString('utf8'));
}

// Grava num temporário e renomeia: um travamento no meio nunca corrompe o cofre.
function persist() {
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(encrypt({ entries })), { mode: 0o600 });
  fs.renameSync(tmp, file());
}

function checkPassword(password) {
  const p = String(password ?? '');
  if (p.length < 8) throw new Error('A senha mestra precisa ter pelo menos 8 caracteres');
  if (p.length > 1024) throw new Error('Senha mestra longa demais');
  return p;
}

async function create(password) {
  if (exists()) throw new Error('O cofre já existe');
  const p = checkPassword(password);
  const salt = crypto.randomBytes(16);
  const my = epoch;
  const k = await derive(p, salt, KDF);
  if (my !== epoch) { k.fill(0); throw new Error('Cofre bloqueado'); }
  header = { v: 1, kdf: { alg: 'scrypt', ...KDF, salt: salt.toString('base64') } };
  key = k;
  entries = [];
  persist();
}

async function unlock(password) {
  const blob = JSON.parse(fs.readFileSync(file(), 'utf8'));
  if (blob.v !== 1 || blob.kdf?.alg !== 'scrypt') throw new Error('Formato de cofre desconhecido');
  const { N, r, p, salt } = blob.kdf;
  const my = epoch;
  const k = await derive(String(password ?? ''), Buffer.from(salt, 'base64'), { N, r, p });
  let data;
  try {
    data = decrypt(blob, k);
  } catch {
    k.fill(0);
    throw new Error('Senha mestra incorreta');
  }
  // A janela foi fechada (ou o cofre bloqueado) enquanto a chave era derivada.
  if (my !== epoch) { k.fill(0); throw new Error('Cofre bloqueado'); }
  key = k;
  header = { v: blob.v, kdf: blob.kdf };
  entries = Array.isArray(data.entries) ? data.entries : [];
}

function lock() {
  epoch++;
  if (key) key.fill(0);
  key = null;
  header = null;
  entries = null;
}

/* ---- entradas ---- */
const TYPES = ['password', 'url', 'username', 'email', 'text'];
const str = (v, max) => String(v ?? '').slice(0, max);

function need() {
  if (!key) throw new Error('Cofre bloqueado');
  return entries;
}

function clean(input) {
  const title = str(input?.title, 120).trim();
  if (!title) throw new Error('Dê um nome para a entrada');
  const fields = (Array.isArray(input?.fields) ? input.fields : []).slice(0, 30)
    .filter((f) => TYPES.includes(f?.type))
    .map((f) => ({
      id: str(f.id, 40) || crypto.randomUUID(),
      type: f.type,
      label: str(f.label, 60).trim(),
      value: str(f.value, 4000)
    }));
  return { title, fields };
}

// A lista nunca leva o valor das senhas para a interface: só "tem senha".
function summary(e) {
  return {
    id: e.id,
    title: e.title,
    updated: e.updated,
    fields: e.fields.map((f) => ({ id: f.id, type: f.type, label: f.label, value: f.type === 'password' ? null : f.value, filled: !!f.value }))
  };
}

const list = () => need().map(summary).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));

function get(id) {
  const e = need().find((x) => x.id === id);
  if (!e) throw new Error('Entrada não encontrada');
  return e;
}

function field(id, fieldId) {
  const f = get(id).fields.find((x) => x.id === fieldId);
  if (!f) throw new Error('Campo não encontrado');
  return f;
}

function save(input) {
  const list = need();
  const data = clean(input);
  const now = Date.now();
  const id = str(input?.id, 40);
  let e = id && list.find((x) => x.id === id);
  if (e) Object.assign(e, data, { updated: now });
  else list.push(e = { id: crypto.randomUUID(), ...data, created: now, updated: now });
  persist();
  return summary(e);
}

function remove(id) {
  const list = need();
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw new Error('Entrada não encontrada');
  list.splice(i, 1);
  persist();
  return true;
}

module.exports = { exists, isUnlocked, create, unlock, lock, list, get, field, save, remove };
