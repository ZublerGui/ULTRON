// Atalhos da barra que abrem coisas do Windows: a pasta Área de Trabalho e o
// WhatsApp Desktop. Nada aqui recebe caminho ou comando do renderer: cada
// função abre só o seu alvo fixo.
// Tudo passa pelo shell do Windows (electron.shell, lido na hora da chamada:
// os testes o trocam para não abrir janelas de verdade).
const electron = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

// WhatsApp da Microsoft Store (o instalador atual do WhatsApp é este pacote)
const WA_FAMILY = '5319275A.WhatsAppDesktop_cv1g1gvanyjgm';
const WA_AUMID = `${WA_FAMILY}!App`;

function exists(p) {
  try { return fs.existsSync(p); } catch { return false; }
}

// A pasta Desktop da pasta do usuário (C:\Users\<usuário>\Desktop). Se ela
// não existir, cai na Área de Trabalho que o Windows usa (que o OneDrive pode
// ter movido para "OneDrive\Ambiente de Trabalho").
function desktopFolder() {
  const home = path.join(os.homedir(), 'Desktop');
  return exists(home) ? home : electron.app.getPath('desktop');
}

async function openDesktopFolder() {
  const dir = desktopFolder();
  return exists(dir) && openWith(dir);
}

// '' = abriu; qualquer outro texto é a mensagem de erro do Windows
async function openWith(target) {
  try { return (await electron.shell.openPath(target)) === ''; } catch { return false; }
}

async function openWhatsApp() {
  const local = process.env.LOCALAPPDATA || '';
  // 1) versão da Store: abre direto pelo id do app
  if (local && exists(path.join(local, 'Packages', WA_FAMILY))) {
    if (await openWith(`shell:AppsFolder\\${WA_AUMID}`)) return true;
  }
  // 2) instalador antigo (fora da Store)
  const legacy = path.join(local, 'WhatsApp', 'WhatsApp.exe');
  if (local && exists(legacy) && await openWith(legacy)) return true;
  // 3) qualquer app registrado para o protocolo whatsapp:
  try {
    await electron.shell.openExternal('whatsapp://');
    return true;
  } catch {
    return false;
  }
}

module.exports = { openDesktopFolder, openWhatsApp };
