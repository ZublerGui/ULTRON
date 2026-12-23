// Abre o Wallpaper Engine (Steam, app 431960).
// Preferimos rodar o launcher.exe direto: se o programa já estiver aberto na
// bandeja, isso traz a janela dele para a frente. Se não acharmos a instalação,
// pedimos para a Steam abrir o jogo.
const { shell } = require('electron');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const APP_ID = '431960';
const DEFAULT_STEAM = 'C:\\Program Files (x86)\\Steam';

function steamPath() {
  return new Promise((resolve) => {
    execFile('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { windowsHide: true }, (err, out) => {
      const m = !err && /SteamPath\s+REG_SZ\s+(.+)/.exec(out);
      resolve(m ? path.normalize(m[1].trim()) : DEFAULT_STEAM);
    });
  });
}

// Bibliotecas da Steam (o jogo pode estar em outro disco).
function libraries(steam) {
  const libs = [steam];
  try {
    const vdf = fs.readFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) libs.push(m[1].replace(/\\\\/g, '\\'));
  } catch { /* sem vdf: fica só a pasta principal */ }
  return [...new Set(libs.map((p) => path.normalize(p)))];
}

let cachedExe = null;

async function findLauncher() {
  if (cachedExe && fs.existsSync(cachedExe)) return cachedExe;
  for (const lib of libraries(await steamPath())) {
    const exe = path.join(lib, 'steamapps', 'common', 'wallpaper_engine', 'launcher.exe');
    if (fs.existsSync(exe)) return (cachedExe = exe);
  }
  return null;
}

async function openWallpaperEngine() {
  if (process.platform !== 'win32') return false;
  const exe = await findLauncher();
  if (exe) {
    try {
      spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore', windowsHide: false }).unref();
      return true;
    } catch { /* cai para a Steam */ }
  }
  try {
    await shell.openExternal(`steam://rungameid/${APP_ID}`);
    return true;
  } catch {
    return false;
  }
}

module.exports = { openWallpaperEngine };
