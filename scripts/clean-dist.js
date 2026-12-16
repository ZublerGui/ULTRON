// Antes de gerar uma versão nova, apaga os executáveis antigos da dist:
// assim só ficam lá o "ULTRON Setup <versão>.exe" e o "ULTRON <versão> Portable.exe"
// da versão atual, sem confusão.
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
if (!fs.existsSync(dist)) process.exit(0);

for (const name of fs.readdirSync(dist)) {
  if (/^ULTRON (Setup .+|.+ Portable)\.exe(\.blockmap)?$/.test(name)) {
    fs.rmSync(path.join(dist, name), { force: true });
    console.log(`removido: dist/${name}`);
  }
}
