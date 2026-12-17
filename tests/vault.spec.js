// Cofre de senhas no executável empacotado (dist/win-unpacked/ULTRON.exe).
// Pasta de dados isolada (--user-data-dir) e a entrada de inicialização do
// Windows é salva antes e restaurada depois, como em packaged.spec.js.
// A área de transferência real também é restaurada no fim.
const { test, expect, _electron: electron } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXE = path.join(__dirname, '..', 'dist', 'win-unpacked', 'ULTRON.exe');
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

const MASTER = 'Mestra#Teste-2026';
const SECRET = 'S3nh@SuperSecreta!XYZ-9071';
const USER = 'joao.cofre.teste';

function readRunEntry() {
  try {
    const out = execFileSync('reg', ['query', RUN_KEY, '/v', 'ULTRON'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const m = out.match(/ULTRON\s+REG_SZ\s+(.*)/);
    return m ? m[1].trim() : null;
  } catch { return null; }
}

function restoreRunEntry(value) {
  if (value === null) {
    try { execFileSync('reg', ['delete', RUN_KEY, '/v', 'ULTRON', '/f'], { stdio: 'ignore' }); } catch {}
  } else {
    execFileSync('reg', ['add', RUN_KEY, '/v', 'ULTRON', '/t', 'REG_SZ', '/d', value, '/f'], { stdio: 'ignore' });
  }
}

// Todos os arquivos da pasta de dados (para garantir que a senha não vazou em lugar nenhum).
function allFiles(dir) {
  const out = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) out.push(...allFiles(p));
    else out.push(p);
  }
  return out;
}

test.skip(process.platform !== 'win32', 'O ULTRON é só para Windows');

test('cofre: abrir pelo botão, criar, editar, buscar, excluir e gravar criptografado', async () => {
  expect(fs.existsSync(EXE), `rode "npm run dist:win" antes (faltando ${EXE})`).toBe(true);

  const savedRun = readRunEntry();
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-vault-e2e-'));
  const app = await electron.launch({ executablePath: EXE, args: [`--user-data-dir=${userData}`] });
  const savedClip = await app.evaluate(({ clipboard }) => clipboard.readText()).catch(() => '');

  const openVault = async (bar) => {
    const [win] = await Promise.all([app.waitForEvent('window'), bar.locator('#vault-btn').click()]);
    await expect(win).toHaveTitle('ULTRON · Cofre');
    return win;
  };

  // O clique fecha a própria página, e às vezes o Playwright perde a confirmação do
  // clique por isso: quem prova que fechou é o botão da barra voltar ao normal.
  const closeVault = async (win, bar) => {
    await win.locator('#close').click({ noWaitAfter: true }).catch(() => {});
    await expect(bar.locator('#vault-btn')).toHaveAttribute('aria-pressed', 'false');
  };

  try {
    const bar = await app.firstWindow();
    await expect(bar.locator('#vault-btn')).toBeVisible();
    // o botão fica à esquerda do campo de comando, junto do botão Tema
    expect(await bar.locator('.side-l #vault-btn').count()).toBe(1);

    /* ---- abrir pelo botão e criar o cofre ---- */
    let v = await openVault(bar);
    await expect(bar.locator('#vault-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(v.locator('#lock-title')).toHaveText('Criar cofre');
    await v.locator('#master').fill(MASTER);
    await v.locator('#master2').fill('outra-coisa');
    await v.locator('#unlock').click();
    await expect(v.locator('#lock-error')).toHaveText('As senhas não conferem');
    await v.locator('#master').fill(MASTER);
    await v.locator('#master2').fill(MASTER);
    await v.locator('#unlock').click();
    await expect(v.locator('#vault-view')).toBeVisible();
    await expect(v.locator('#count')).toHaveText('0 entradas');

    /* ---- criar entrada com os campos escolhidos ---- */
    await v.locator('#new').click();
    await v.locator('#ed-title').fill('Banco Teste');
    const ed = v.locator('#editor');
    await ed.locator('.ed-field[data-type="username"] .ed-val').fill(USER);
    await ed.locator('.ed-field[data-type="password"] .ed-val').fill(SECRET);
    await ed.locator('[data-add="email"]').click();
    await ed.locator('.ed-field[data-type="email"] .ed-val').fill('joao@exemplo.com');
    await ed.locator('[data-add="url"]').click();
    await ed.locator('.ed-field[data-type="url"] .ed-val').fill('example.com/login');
    await ed.locator('#ed-save').click();

    await expect(v.locator('#count')).toHaveText('1 entrada');
    await expect(v.locator('#detail-title')).toHaveText('Banco Teste');
    await expect(v.locator('.d-field')).toHaveCount(4);
    // senha oculta por padrão
    const pw = v.locator('.d-field[data-type="password"]');
    await expect(pw.locator('.f-val')).not.toContainText(SECRET);
    await expect(v.locator('#detail')).not.toContainText(SECRET);
    // mostrar / ocultar
    await pw.locator('.reveal').click();
    await expect(pw.locator('.f-val')).toHaveText(SECRET);
    await pw.locator('.reveal').click();
    await expect(pw.locator('.f-val')).not.toContainText(SECRET);
    // copiar senha e usuário
    await pw.locator('.copy').click();
    await expect(v.locator('#toast')).toContainText('copiado');
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(SECRET);
    await v.locator('.d-field[data-type="username"] .copy').click();
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(USER);
    await expect(v.locator('.d-field[data-type="url"] .open')).toBeVisible();

    /* ---- editar: renomear, remover a URL, adicionar uma nota ---- */
    await v.locator('#edit').click();
    await expect(v.locator('#editor')).toBeVisible();
    await expect(v.locator('.ed-field[data-type="password"] .ed-val')).toHaveValue(SECRET);
    await v.locator('#ed-title').fill('Banco Editado');
    await v.locator('.ed-field[data-type="url"] .del-field').click();
    await v.locator('[data-add="text"]').click();
    await v.locator('.ed-field[data-type="text"] .ed-label').fill('PIN do cartão');
    await v.locator('.ed-field[data-type="text"] .ed-val').fill('4321');
    await v.locator('#ed-save').click();
    await expect(v.locator('#detail-title')).toHaveText('Banco Editado');
    await expect(v.locator('.d-field[data-type="url"]')).toHaveCount(0);
    await expect(v.locator('.d-field[data-type="text"] .f-label')).toHaveText('PIN do cartão');
    await expect(v.locator('.entry')).toHaveCount(1);

    /* ---- segunda entrada só com e-mail (nenhum campo obrigatório além do nome) ---- */
    await v.locator('#new').click();
    await v.locator('#ed-title').fill('Gmail');
    await v.locator('.ed-field[data-type="username"] .del-field').click();
    await v.locator('.ed-field[data-type="password"] .del-field').click();
    await v.locator('[data-add="email"]').click();
    await v.locator('.ed-field[data-type="email"] .ed-val').fill('pessoa@gmail.com');
    await v.locator('#ed-save').click();
    await expect(v.locator('#count')).toHaveText('2 entradas');

    /* ---- buscar ---- */
    await v.locator('#search').fill('gmail');
    await expect(v.locator('.entry')).toHaveCount(1);
    await expect(v.locator('.entry b')).toHaveText('Gmail');
    await v.locator('#search').fill(USER);
    await expect(v.locator('.entry b')).toHaveText('Banco Editado');
    await v.locator('#search').fill('banco editádo');   // sem diferenciar acento/maiúscula
    await expect(v.locator('.entry')).toHaveCount(1);
    await v.locator('#search').fill(SECRET);              // senha não entra na busca
    await expect(v.locator('.entry')).toHaveCount(0);
    await expect(v.locator('#entries')).toContainText('Nada encontrado');
    await v.locator('#search').fill('');
    await expect(v.locator('.entry')).toHaveCount(2);

    /* ---- excluir com confirmação dentro da interface ---- */
    await v.locator('.entry', { hasText: 'Gmail' }).click();
    await v.locator('#delete').click();
    await expect(v.locator('#confirm')).toBeVisible();
    await v.locator('#confirm-cancel').click();
    await expect(v.locator('#confirm')).toBeHidden();
    await expect(v.locator('.entry')).toHaveCount(2);
    await v.locator('#delete').click();
    await v.locator('#confirm-ok').click();
    await expect(v.locator('.entry')).toHaveCount(1);
    await expect(v.locator('.entry b')).toHaveText('Banco Editado');

    /* ---- o que está em disco ---- */
    const file = path.join(userData, 'vault.json');
    const raw = fs.readFileSync(file, 'utf8');
    const blob = JSON.parse(raw);
    expect(blob.kdf.alg).toBe('scrypt');
    expect(Object.keys(blob).sort()).toEqual(['ct', 'iv', 'kdf', 'tag', 'v']);
    for (const plain of [SECRET, USER, 'Banco Editado', 'joao@exemplo.com', 'PIN do cartão', MASTER]) {
      expect(raw.includes(plain), `"${plain}" em texto puro no vault.json`).toBe(false);
    }

    /* ---- bloquear e desbloquear ---- */
    await v.locator('#lock').click();
    await expect(v.locator('#lock-title')).toHaveText('Cofre bloqueado');
    await expect(v.locator('#vault-view')).toBeHidden();
    await expect(v.locator('#entries')).toBeEmpty();   // nada decifrado fica na tela bloqueada
    await v.locator('#master').fill('senha-errada');
    await v.locator('#unlock').click();
    await expect(v.locator('#lock-error')).toHaveText('Senha mestra incorreta');
    await v.locator('#master').fill(MASTER);
    await v.locator('#unlock').click();
    await expect(v.locator('#vault-view')).toBeVisible();
    await expect(v.locator('.entry b')).toHaveText('Banco Editado');

    /* ---- fechar a janela bloqueia; reabrir pede a senha ---- */
    await closeVault(v, bar);
    v = await openVault(bar);
    await expect(v.locator('#lock-title')).toHaveText('Cofre bloqueado');
    await v.locator('#master').fill(MASTER);
    await v.locator('#unlock').click();
    await expect(v.locator('#vault-view')).toBeVisible();
    await expect(v.locator('.entry b')).toHaveText('Banco Editado');

    /* ---- fechar no meio de um desbloqueio não deixa o cofre aberto ---- */
    await closeVault(v, bar);
    v = await openVault(bar);
    await v.locator('#master').fill(MASTER);
    await v.locator('#unlock').click();
    await closeVault(v, bar);                   // antes de o scrypt terminar
    await new Promise((r) => setTimeout(r, 1500));
    v = await openVault(bar);
    await expect(v.locator('#lock-view')).toBeVisible();
    await expect(v.locator('#vault-view')).toBeHidden();

    // Com o app fechado (o Chromium solta os arquivos): a senha e a senha mestra
    // não aparecem em nenhum arquivo da pasta de dados.
    if (savedClip) await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), savedClip).catch(() => {});
    await app.close();
    for (const f of allFiles(userData)) {
      const buf = fs.readFileSync(f);
      for (const plain of [SECRET, MASTER]) {
        expect(buf.includes(Buffer.from(plain, 'utf8')) || buf.includes(Buffer.from(plain, 'utf16le')), `"${plain}" encontrado em ${f}`).toBe(false);
      }
    }
  } finally {
    // ao sair, o próprio app limpa o que o cofre copiou; aqui só devolve o texto que havia antes
    if (savedClip) await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), savedClip).catch(() => {});
    await app.close().catch(() => {});
    restoreRunEntry(savedRun);
    fs.rmSync(userData, { recursive: true, force: true });
  }
});
