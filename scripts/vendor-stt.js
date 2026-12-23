// Copia para renderer/central/vendor/ os arquivos do Whisper no navegador
// (transformers.js + ONNX Runtime em WebAssembly). Eles vão dentro do app, para a
// Central não depender de CDN. Roda sozinho antes do `npm start` e do build.
// A pasta vendor/ fica fora do git (é gerada a partir do node_modules).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'renderer', 'central', 'vendor');
const files = [
  ['@huggingface/transformers/dist/transformers.min.js', 'transformers.min.js'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.mjs'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm', 'ort-wasm-simd-threaded.asyncify.wasm']
];

fs.mkdirSync(out, { recursive: true });
for (const [from, to] of files) {
  const src = path.join(root, 'node_modules', from);
  if (!fs.existsSync(src)) throw new Error(`faltando ${from}: rode npm install`);
  const dst = path.join(out, to);
  const same = fs.existsSync(dst) && fs.statSync(dst).size === fs.statSync(src).size && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs;
  if (!same) fs.copyFileSync(src, dst);
}
console.log('Whisper (transformers.js + ONNX Runtime) em renderer/central/vendor/');
