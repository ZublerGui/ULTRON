// Separa os pesos de um modelo ONNX sem copiar nada: devolve só o "esqueleto" (o grafo),
// com cada peso grande apontando para o lugar dele no arquivo original. O ONNX Runtime
// então manda cada peso direto para a placa de vídeo, em vez de guardar o modelo inteiro
// (duas vezes) na memória do WebAssembly, que cresce e nunca mais encolhe.
//
// O arquivo é um protobuf: ModelProto.graph = 7 · GraphProto.initializer = 5 ·
// TensorProto.raw_data = 9, external_data = 13, data_location = 14 (1 = externo).
const BIG = 1024;                       // pesos menores que isto ficam no esqueleto
const utf8 = new TextEncoder();

function varint(n) {
  const out = [];
  while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); }
  out.push(n);
  return Uint8Array.from(out);
}

const size = (parts) => parts.reduce((sum, p) => sum + p.length, 0);
const block = (field, parts) => [varint(field * 8 + 2), varint(size(parts)), ...parts];

// campos de uma mensagem: { field, from (com a etiqueta), start, end }
function* fields(file, pos, end) {
  const read = () => {
    let n = 0, k = 1, byte;
    do { byte = file[pos++]; n += (byte & 127) * k; k *= 128; } while (byte & 128);
    return n;
  };
  while (pos < end) {
    const from = pos;
    const tag = read();
    const wire = tag & 7;
    let start = pos;
    if (wire === 2) { const len = read(); start = pos; pos += len; }
    else if (wire === 0) read();
    else if (wire === 1) pos += 8;
    else if (wire === 5) pos += 4;
    else throw new Error('modelo ONNX inesperado');
    yield { field: tag >>> 3, from, start, end: pos };
  }
}

export function slim(file, location) {
  const entry = (key, value) => block(13, [...block(1, [utf8.encode(key)]), ...block(2, [utf8.encode(String(value))])]);
  const tensor = (f) => {
    const all = [...fields(file, f.start, f.end)];
    const raw = all.find((x) => x.field === 9);
    if (!raw || raw.end - raw.start < BIG) return [file.subarray(f.from, f.end)];
    return block(5, [
      ...all.filter((x) => x !== raw).map((x) => file.subarray(x.from, x.end)),
      ...entry('location', location), ...entry('offset', raw.start), ...entry('length', raw.end - raw.start),
      varint(14 * 8), varint(1)
    ]);
  };
  const graph = (g) => block(7, [...fields(file, g.start, g.end)].flatMap((f) => (f.field === 5 ? tensor(f) : [file.subarray(f.from, f.end)])));
  const parts = [...fields(file, 0, file.length)].flatMap((f) => (f.field === 7 ? graph(f) : [file.subarray(f.from, f.end)]));
  const out = new Uint8Array(size(parts));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
