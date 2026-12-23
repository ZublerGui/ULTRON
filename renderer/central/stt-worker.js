// Transcrição local da fala (Whisper, via transformers.js) num worker, fora da
// thread do HUD. O áudio nunca sai do PC: só o modelo é baixado, uma vez, do
// Hugging Face (fica no cache da Central).
//
// Mensagens recebidas:  { type: 'load' } | { type: 'transcribe', id, audio: Float32Array (16 kHz) }
// Mensagens enviadas:   progress | ready | restart | text | error
import { pipeline, env } from './vendor/transformers.min.js';
import { slim } from './onnx-slim.js';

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

const GPU = { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } };
const GPU_FILES = ['encoder_model.onnx', 'decoder_model_merged_q4.onnx'];

async function build(dev) {
  const opts = dev === 'webgpu' ? GPU : { device: 'wasm', dtype: 'q8' };
  return pipeline('automatic-speech-recognition', MODEL, { ...opts, progress_callback: progress });
}

// Com o modelo já baixado, economiza ~400 MB: o ONNX Runtime recebe só o esqueleto de cada
// arquivo e busca os pesos direto do arquivo aberto (onnx-slim.js), em vez de copiar tudo
// para a memória do WebAssembly. Os pesos e as contas são os mesmos.
// (storageBufferCacheMode fica no padrão, "bucket": o "simple" gasta menos em frases curtas, mas
// guarda um buffer de cada tamanho e numa transcrição longa ou repetida passa de 3 GB.)
// Devolve null se ainda falta baixar algum arquivo.
async function buildLight() {
  const store = await caches.open(env.cacheKey);
  const url = (file) => `https://huggingface.co/${MODEL}/resolve/main/onnx/${file}`;
  for (const file of GPU_FILES) if (!(await store.match(url(file)))) return null;

  const models = new Map();                       // endereço -> { file, skeleton }
  const open = (at) => {
    if (!models.has(at)) {
      models.set(at, (async () => {
        const file = new Uint8Array(await (await store.match(at)).arrayBuffer());
        return { file, skeleton: slim(file, `${at.split('/').pop()}_data`) };
      })());
    }
    return models.get(at);
  };
  // resposta pronta, sem copiar os bytes como um Response de verdade faria
  const answer = (bytes) => ({ status: 200, ok: true, headers: new Headers({ 'content-length': String(bytes.length) }), arrayBuffer: async () => bytes.buffer });
  env.customCache = {
    async match(request) {
      const at = String(request.url || request);
      if (GPU_FILES.some((f) => at === url(f))) return answer((await open(at)).skeleton);
      if (GPU_FILES.some((f) => at === `${url(f)}_data`)) return answer((await open(at.slice(0, -'_data'.length))).file);
      return store.match(request);
    },
    put: (...args) => store.put(...args)
  };
  env.useCustomCache = true;
  try {
    return await pipeline('automatic-speech-recognition', MODEL, {
      ...GPU,
      use_external_data_format: Object.fromEntries(GPU_FILES.map((f) => [f, 1]))
    });
  } finally {
    env.useCustomCache = false;
    env.customCache = null;
    models.clear();
  }
}

// Do mais econômico ao mais compatível. Quando a criação de uma sessão falha, o transformers.js
// repete o mesmo erro em toda tentativa seguinte do mesmo worker: a próxima forma precisa de um
// worker novo, que a Central abre ao receber "restart".
const FORMS = ['light', 'webgpu', 'wasm'];
const form = new URLSearchParams(self.location.search).get('form') || FORMS[0];

function load() {
  if (asr) return Promise.resolve(asr);
  if (loading) return loading;
  loading = (async () => {
    device = form !== 'wasm' && (await hasWebGPU()) ? 'webgpu' : 'wasm';
    let light = false;
    try {
      if (device === 'webgpu' && form === 'light') asr = await buildLight();
      light = !!asr;
      if (!asr) asr = await build(device);
    } catch (err) {
      if (device === 'wasm') throw err;
      console.warn(`Whisper (${form}) falhou:`, err);
      postMessage({ type: 'restart', form: FORMS[FORMS.indexOf(form) + 1] });
      return new Promise(() => {});    // este worker vai ser encerrado
    }
    postMessage({ type: 'ready', device, light, threads: env.backends.onnx.wasm.numThreads });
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
