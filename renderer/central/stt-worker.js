// Transcrição local da fala (Whisper, via transformers.js) num worker, fora da
// thread do HUD. O áudio nunca sai do PC: só o modelo é baixado, uma vez, do
// Hugging Face (fica no cache da Central).
//
// Mensagens recebidas:  { type: 'load' } | { type: 'transcribe', id, audio: Float32Array (16 kHz) }
// Mensagens enviadas:   progress | ready | text | error
import { pipeline, env } from './vendor/transformers.min.js';

const MODEL = 'onnx-community/whisper-base';

env.allowLocalModels = false;
env.useBrowserCache = true;
// os arquivos do ONNX Runtime vão junto com o app (scripts/vendor-stt.js), nada de CDN
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
// a página é isolada (COOP/COEP): dá para usar várias threads
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)) : 1;

let asr = null;
let loading = null;
let device = 'wasm';

async function hasWebGPU() {
  try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { return false; }
}

function progress(p) {
  if (p && p.status === 'progress') postMessage({ type: 'progress', file: p.file, loaded: p.loaded || 0, total: p.total || 0 });
}

async function build(dev) {
  const opts = dev === 'webgpu'
    ? { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } }
    : { device: 'wasm', dtype: 'q8' };
  return pipeline('automatic-speech-recognition', MODEL, { ...opts, progress_callback: progress });
}

function load() {
  if (asr) return Promise.resolve(asr);
  if (loading) return loading;
  loading = (async () => {
    device = (await hasWebGPU()) ? 'webgpu' : 'wasm';
    try {
      asr = await build(device);
    } catch (err) {
      if (device !== 'webgpu') throw err;
      device = 'wasm';                 // placa sem suporte: cai para a CPU
      asr = await build(device);
    }
    postMessage({ type: 'ready', device, threads: env.backends.onnx.wasm.numThreads });
    return asr;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

self.onmessage = async ({ data }) => {
  if (!data) return;
  if (data.type === 'load') {
    try { await load(); } catch (err) { postMessage({ type: 'error', message: err?.message || String(err) }); }
    return;
  }
  if (data.type === 'transcribe') {
    const started = performance.now();
    try {
      const run = await load();
      const out = await run(data.audio, { language: 'portuguese', task: 'transcribe' });
      postMessage({ type: 'text', id: data.id, text: String(out?.text || '').trim(), ms: Math.round(performance.now() - started) });
    } catch (err) {
      postMessage({ type: 'error', id: data.id, message: err?.message || String(err) });
    }
  }
};
