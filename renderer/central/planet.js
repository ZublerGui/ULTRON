'use strict';
// O planeta do HUD na placa de vídeo: pontos da superfície, malha, cinturão de areia,
// poeira (4.700 partículas), régua e espectro, com WebGL2.
//
// Antes cada grão era somado a um Path2D, quadro a quadro, no processador: metade do
// custo da Central e centenas de MB de lixo. Aqui as partículas são gravadas uma vez na
// placa e o shader calcula posição, luz e tamanho; o central.js só manda os números do
// quadro e copia o resultado para o canvas do HUD.
//
// O desenho é o mesmo do canvas 2D (drawPlanet2D, que continua lá para PCs sem WebGL2):
// lá, cada tom é um traçado só, então grãos do mesmo tom não se somam onde se cruzam.
// Para dar igual, a cobertura de cada tom vai para um canal próprio (que satura em 1) e
// uma segunda passada soma os tons com suas cores:
//   0-4 superfície · 5 varredura · 6-10 grãos · 11 grãos fortes · 12 malha de trás · 13 da frente
window.ULTRON_PLANET = (() => {
  const TONES = 14;
  const TARGETS = 4;                    // 4 texturas RGBA = 16 canais

  const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

  const COMMON = `${HEAD}
uniform vec2 uSize;      // tamanho desta tela, em pixels
uniform vec2 uCenter;    // centro do planeta, em pixels desta tela
uniform float uScale;    // raio do planeta (Rs) em pixels
uniform float uPx;       // escala dos pontos, em pixels
uniform vec2 uSpin;      // cos, sen da rotação do planeta
uniform vec2 uPitch;     // cos, sen da altura da câmera
uniform float uCam;
uniform float uDisc;     // raio aparente do planeta
in vec2 corner;          // canto do quadrado: -1..1
flat out int tone;
const float LV = 5.0;

// espaço do planeta -> tela: xy projetado, z da câmera, escala da perspectiva
vec4 view(vec3 v, vec2 spin) {
  v = vec3(v.x * spin.x + v.z * spin.y, v.y, -v.x * spin.y + v.z * spin.x);
  float y = v.y * uPitch.x - v.z * uPitch.y;
  float z = v.y * uPitch.y + v.z * uPitch.x;
  float k = uCam / (uCam - z);
  return vec4(v.x * k, y * k, z, k);
}
vec4 place(vec2 at) { return vec4(at.x / uSize.x * 2.0 - 1.0, 1.0 - at.y / uSize.y * 2.0, 0.0, 1.0); }
const vec4 NOWHERE = vec4(2.0, 2.0, 0.0, 1.0);
`;

  // superfície: círculos com luz (lado aceso, terminador, lado escuro) e a faixa da varredura
  const SURFACE = `${COMMON}
in vec3 pos;
in vec2 info;            // latitude 0..1, desvio na montagem
uniform float uBass[20];
uniform float uGate, uSpeak, uWave, uForm, uScan, uBand;
uniform vec3 uLight;
flat out vec3 disc;      // centro e raio, em pixels
float bassAt(float lat) {
  float m = 1.0 - abs(2.0 * lat - 1.0);
  float f = (1.0 - m) * 19.0;
  int k = int(floor(f));
  return mix(uBass[k], uBass[min(19, k + 1)], f - float(k));
}
void main() {
  float lat = info.x;
  float d = 1.0 + bassAt(lat) * uGate * 0.22 + uSpeak * 0.05 * sin(lat * 26.0 - uWave) + (1.0 - uForm) * info.y;
  vec4 p = view(pos * d, uSpin);
  vec3 n = vec3(p.xy / p.w, p.z) / d;
  float v;
  if (n.z < 0.0) v = 0.05 + (1.0 + n.z) * 0.08;
  else v = min(1.0, 0.1 + max(0.0, dot(n, uLight)) * 0.85 + pow(1.0 - n.z, 3.0) * 0.55);
  tone = abs(lat - uScan) < uBand && n.z > -0.1 ? 5 : int(min(LV - 1.0, floor(v * LV)));
  disc = vec3(uCenter + p.xy * uScale, (0.3 + v * 0.75) * uPx * p.w);
  gl_Position = place(disc.xy + corner * (disc.z + 1.0));
}`;

  // grãos: quadradinhos. O cinturão orbita (os de dentro mais rápido); a poeira gira com o planeta
  const GRAINS = `${COMMON}
in vec4 pos;             // cinturão: raio, ângulo, altura, velocidade · poeira: x, y, z, -1
in vec2 look;            // tamanho, brilho
uniform float uOrbit, uPush;
uniform vec2 uTilt, uYaw, uRoll, uDrag;
flat out vec4 box;       // cantos do grão, em pixels
void main() {
  vec4 p;
  if (pos.w >= 0.0) {
    float a = pos.y + pos.w * uOrbit;
    float r = pos.x * uPush;
    vec3 q = vec3(cos(a) * r, pos.z, sin(a) * r);
    q = vec3(q.x, q.y * uTilt.x - q.z * uTilt.y, q.y * uTilt.y + q.z * uTilt.x);
    p = view(q, uYaw);
    p.xy = vec2(p.x * uRoll.x - p.y * uRoll.y, p.x * uRoll.y + p.y * uRoll.x);
  } else {
    p = view(pos.xyz * uPush, uDrag);
  }
  float away = dot(p.xy, p.xy);
  float depth = clamp((p.z / 2.0 + 1.0) / 2.0, 0.0, 1.0);
  float over = p.z > 0.0 && away < uDisc * uDisc ? 1.45 : 1.0;
  float b = min(1.0, look.y * (0.35 + depth * 0.75) * over);
  tone = b > 0.82 ? 11 : 6 + int(min(LV - 1.0, floor(b * LV)));
  float size = look.x * uPx * p.w * (0.8 + depth * 0.4);
  vec2 at = uCenter + p.xy * uScale;
  box = vec4(at - size / 2.0, at + size / 2.0);
  // atrás do planeta e dentro do disco dele: escondido
  gl_Position = p.z < 0.0 && away < uDisc * uDisc * 0.98 ? NOWHERE : place(at + corner * (size / 2.0 + 1.0));
}`;

  // malha: meridianos e paralelos, um traço fino por trecho
  const MESH = `${COMMON}
in vec3 pos;
in vec3 to;
uniform float uWidth;
flat out vec4 ends;
void main() {
  vec4 a = view(pos, uSpin), b = view(to, uSpin);
  tone = a.z + b.z >= 0.0 ? 13 : 12;
  ends = vec4(uCenter + a.xy * uScale, uCenter + b.xy * uScale);
  vec2 dir = normalize(ends.zw - ends.xy + vec2(1e-6, 0.0));
  vec2 side = vec2(-dir.y, dir.x) * (uWidth / 2.0 + 1.0);
  gl_Position = place((corner.x < 0.0 ? ends.xy - dir : ends.zw + dir) + side * corner.y);
}`;

  // cada tom escreve só no canal dele
  const OUT = `${HEAD}
uniform vec2 uSize;
flat in int tone;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
layout(location = 3) out vec4 o3;
vec2 here() { return vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y); }
void emit(float cover) {
  vec4 v = vec4(equal(ivec4(tone & 3), ivec4(0, 1, 2, 3))) * cover;
  int t = tone >> 2;
  o0 = t == 0 ? v : vec4(0.0);
  o1 = t == 1 ? v : vec4(0.0);
  o2 = t == 2 ? v : vec4(0.0);
  o3 = t == 3 ? v : vec4(0.0);
}
`;
  // quanto do pixel o círculo cobre: 8 x 8 amostras (os pontos têm 1 a 3 pixels)
  const DISC = `${OUT}
flat in vec3 disc;
void main() {
  vec2 d = here() - disc.xy;
  float hit = 0.0;
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
    vec2 q = d + (vec2(x, y) + 0.5) / 8.0 - 0.5;
    hit += step(dot(q, q), disc.z * disc.z);
  }
  emit(hit / 64.0);
}`;
  // quadrado alinhado aos pixels: a cobertura é exata
  const BOX = `${OUT}
flat in vec4 box;
void main() {
  vec2 p = here();
  vec2 c = max(vec2(0.0), min(box.zw, p + 0.5) - max(box.xy, p - 0.5));
  emit(c.x * c.y);
}`;
  const SEGMENT = `${OUT}
flat in vec4 ends;
uniform float uWidth;
void main() {
  vec2 ab = ends.zw - ends.xy;
  float len = length(ab);
  vec2 dir = ab / max(len, 1e-6);
  vec2 d = here() - ends.xy;
  float hit = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 q = d + (vec2(x, y) + 0.5) / 4.0 - 0.5;
    float along = dot(q, dir);
    hit += step(0.0, along) * step(along, len) * step(abs(q.x * dir.y - q.y * dir.x), uWidth / 2.0);
  }
  emit(hit / 16.0);
}`;

  // régua e espectro: traços soltos em volta do planeta, cada um com sua cor
  const BARS = `${HEAD}
uniform vec2 uSize, uCenter;
uniform float uDial, uDpr;
in vec2 corner;
in vec4 bar;             // ângulo, começo, comprimento, gira com a régua
in vec4 ink;
in vec2 cap;             // meia espessura, ponta redonda
flat out vec4 line;      // direção, começo, comprimento
flat out vec2 tip;
flat out vec4 paint;
void main() {
  float a = bar.x + bar.w * uDial;
  vec2 dir = vec2(cos(a), sin(a));
  line = vec4(dir, bar.yz * uDpr);
  tip = vec2(cap.x * uDpr, cap.y);
  paint = vec4(ink.rgb / 255.0, 1.0) * ink.a;
  vec2 half_ = vec2(line.w / 2.0, 0.0) + tip.x + 1.0;
  vec2 at = uCenter + dir * (line.z + line.w / 2.0 + corner.x * half_.x) + vec2(-dir.y, dir.x) * corner.y * half_.y;
  gl_Position = vec4(at.x / uSize.x * 2.0 - 1.0, 1.0 - at.y / uSize.y * 2.0, 0.0, 1.0);
}`;
  const BARS_INK = `${HEAD}
uniform vec2 uSize, uCenter;
uniform float uAlpha;
flat in vec4 line;
flat in vec2 tip;
flat in vec4 paint;
out vec4 color;
void main() {
  vec2 d = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) - uCenter;
  float hit = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 q = d + (vec2(x, y) + 0.5) / 4.0 - 0.5;
    vec2 at = vec2(dot(q, line.xy) - line.z, q.y * line.x - q.x * line.y);
    float past = at.x - clamp(at.x, 0.0, line.w);       // o quanto passou da ponta
    hit += tip.y > 0.5 ? step(length(vec2(past, at.y)), tip.x) : step(abs(past), 0.0) * step(abs(at.y), tip.x);
  }
  color = paint * uAlpha * hit / 16.0;
}`;

  const FULL = `${HEAD}
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;
  const MIX = `${HEAD}
uniform sampler2D t0, t1, t2, t3;
uniform vec4 uTone[${TONES}];   // cor (0..1) e opacidade de cada tom
uniform float uAlpha;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 c[4] = vec4[4](texelFetch(t0, at, 0), texelFetch(t1, at, 0), texelFetch(t2, at, 0), texelFetch(t3, at, 0));
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${TONES}; i++) sum += vec4(uTone[i].rgb, 1.0) * uTone[i].a * c[i >> 2][i & 3];
  color = min(sum * uAlpha, 1.0);
}`;

  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join(' ');
      throw new Error(`planeta: ${log}`);
    }
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  // parts: { surface, surfaceInfo, grains, grainsLook, mesh, bars } em Float32Array
  function create(parts) {
    const canvas = new OffscreenCanvas(1, 1);
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl || gl.getParameter(gl.MAX_DRAW_BUFFERS) < TARGETS) return null;
    // sem aceleração de vídeo o WebGL é emulado no processador: o canvas 2D é bem mais rápido
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info && /swiftshader|llvmpipe|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) return null;
    let lost = false;
    canvas.addEventListener('webglcontextlost', () => { lost = true; });

    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // um conjunto de partículas: programa + atributos por instância
    function group(vs, fs, attrs, count) {
      const { p, u } = program(gl, vs, fs);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const bind = (name, buffer, size, stride, offset, step) => {
        const at = gl.getAttribLocation(p, name);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4);
        gl.vertexAttribDivisor(at, step);
      };
      bind('corner', quad, 2, 0, 0, 0);
      const buffers = [];
      for (const { data, fields } of attrs) {
        const buffer = gl.createBuffer();
        buffers.push(buffer);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        const stride = fields.reduce((n, f) => n + f[1], 0);
        let offset = 0;
        for (const [name, size] of fields) { bind(name, buffer, size, stride, offset, 1); offset += size; }
      }
      gl.bindVertexArray(null);
      return { p, u, vao, count, buffers };
    }

    const surface = group(SURFACE, DISC, [
      { data: parts.surface, fields: [['pos', 3]] }, { data: parts.surfaceInfo, fields: [['info', 2]] }
    ], parts.surface.length / 3);
    const grains = group(GRAINS, BOX, [
      { data: parts.grains, fields: [['pos', 4]] }, { data: parts.grainsLook, fields: [['look', 2]] }
    ], parts.grains.length / 4);
    const mesh = group(MESH, SEGMENT, [{ data: parts.mesh, fields: [['pos', 3], ['to', 3]] }], parts.mesh.length / 6);
    const mix = group(FULL, MIX, [], 1);
    const bars = group(BARS, BARS_INK, [{ data: parts.bars, fields: [['bar', 4], ['ink', 4], ['cap', 2]] }], parts.bars.length / 10);

    const frame = gl.createFramebuffer();
    const textures = Array.from({ length: TARGETS }, () => gl.createTexture());
    const tones = new Float32Array(TONES * 4);

    function resize(w, h) {
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      textures.forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      });
      gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    }

    const set = (u, name, ...v) => { if (u[name]) gl[`uniform${v.length}f`](u[name], ...v); };

    // f: os números do quadro (ver drawPlanet em central.js)
    function draw(f) {
      if (lost || gl.isContextLost()) return false;
      resize(f.w, f.h);
      gl.viewport(0, 0, f.w, f.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const { p, u, vao, count } of [mesh, surface, grains]) {
        gl.useProgram(p);
        set(u, 'uSize', f.w, f.h);
        set(u, 'uCenter', f.x, f.y);
        set(u, 'uScale', f.scale);
        set(u, 'uPx', f.px);
        set(u, 'uSpin', Math.cos(f.rot), Math.sin(f.rot));
        set(u, 'uPitch', Math.cos(f.pitch), Math.sin(f.pitch));
        set(u, 'uCam', f.cam);
        set(u, 'uDisc', f.disc);
        set(u, 'uWidth', f.lineWidth);
        set(u, 'uGate', f.gate);
        set(u, 'uSpeak', f.speak);
        set(u, 'uWave', f.wave);
        set(u, 'uForm', f.form);
        set(u, 'uScan', f.scan);
        set(u, 'uBand', f.band);
        set(u, 'uLight', ...f.light);
        if (u.uBass) gl.uniform1fv(u.uBass, f.bass);
        set(u, 'uOrbit', f.orbit);
        set(u, 'uPush', f.push);
        set(u, 'uTilt', Math.cos(f.tilt), Math.sin(f.tilt));
        set(u, 'uYaw', Math.cos(f.yaw), Math.sin(f.yaw));
        set(u, 'uRoll', Math.cos(f.roll), Math.sin(f.roll));
        set(u, 'uDrag', Math.cos(f.rot * 0.85), Math.sin(f.rot * 0.85));
        gl.bindVertexArray(vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(mix.p);
      for (let i = 0; i < TARGETS; i++) gl.uniform1i(mix.u[`t${i}`], i);
      f.tones.forEach(([c, a], i) => { tones.set([c[0] / 255, c[1] / 255, c[2] / 255, Math.min(1, a)], i * 4); });
      gl.uniform4fv(mix.u.uTone, tones);
      gl.uniform1f(mix.u.uAlpha, f.alpha);
      gl.bindVertexArray(mix.vao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.BLEND);
      gl.useProgram(bars.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, bars.buffers[0]);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, parts.bars);
      set(bars.u, 'uSize', f.w, f.h);
      set(bars.u, 'uCenter', f.x, f.y);
      set(bars.u, 'uDial', f.dial);
      set(bars.u, 'uDpr', f.dpr);
      set(bars.u, 'uAlpha', f.alpha);
      gl.bindVertexArray(bars.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, bars.count);
      return true;
    }

    // o central.js mudou os ângulos do cinturão em parts.grains
    function refresh() {
      gl.bindBuffer(gl.ARRAY_BUFFER, grains.buffers[0]);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, parts.grains);
    }

    return { canvas, draw, refresh };
  }

  return { create };
})();
