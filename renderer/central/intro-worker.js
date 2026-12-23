'use strict';
// Abertura da Central: "o despertar do olho", desenhada em WebGL2 dentro deste worker.
//
// Por que um worker: aqui a animação tem o próprio relógio de quadros e não depende
// da página. Mesmo que a janela esteja ocupada carregando, os quadros saem no ritmo
// do monitor.
//
// Roteiro (segundos):
//   0,00  duas pálpebras escuras se fecham sobre a área de trabalho (a janela é
//         transparente: é a tela que "pisca") e batem numa linha de luz
//   0,54  a linha se abre como o olho do ULTRON: o emblema do tema gira muito rápido
//   1,20  o olho trava: onda de choque, as pálpebras somem e entra o nome com glitch
//   2,20  a câmera mergulha pela pupila, que vira um portal para o HUD
//
// Cada tema muda as cores, o emblema e o jeito da energia (themes.js, chave "intro"):
// chamas, raios, ondas concêntricas ou espiral; giro num golpe só ou aos trancos.
//
// Duas passadas: a energia (ruído, chamas, fumaça) sai em resolução baixa, porque é
// toda borrada; o olho, as pálpebras e o texto saem na resolução cheia por cima.
//
// Mensagens que chegam: init { canvas, eye }, play { ... }, skip.
// Mensagens que saem: start, closed, portal, done { stats }, fail { message }.

const T = { close: 0.34, open: 0.54, lock: 1.2, dive: 2.2, portal: 2.34, end: 3.08 };
const LOW = 0.42;                  // resolução da passada de energia
const EMB_MARGIN = 1.3;            // a textura do desenho tem 30% de folga em volta (o que passar do disco não é cortado)

const VERT = `#version 300 es
in vec2 pos;
void main() { gl_Position = vec4(pos, 0., 1.); }`;

const COMMON = `#version 300 es
precision highp float;
#define TAU 6.2831853
uniform vec2 uC;        // centro do olho (px desta passada, y para cima)
uniform float uR;       // raio da íris (px desta passada)
uniform float uT;       // tempo
uniform float uZoom;    // mergulho pela pupila
uniform float uAng;     // giro do emblema
uniform vec4 uShock;    // raio, força, largura, brilho da onda de choque
uniform sampler2D uNoise;
out vec4 o;
// a onda de choque entorta a imagem por onde passa
vec2 warp(vec2 p) {
  float r = length(p) + 1e-4;
  float d = (r - uShock.x) / uShock.z;
  return p - (p / r) * uShock.y * exp(-d * d) * d;
}`;

/* ---- passada 1: energia. Saída: x = corpo (cor principal), y = quente (cor de detalhe) ---- */
const FRAG_ENERGY = `${COMMON}
uniform vec4 uFx;       // chamas, raios, ondas, espiral
uniform float uArms;
uniform float uE;       // força geral
uniform float uWarp;    // riscos de velocidade
uniform float uHalo;
vec4 nz(vec2 uv) { return textureLod(uNoise, uv, 0.); }
void main() {
  vec2 p = warp((gl_FragCoord.xy - uC) / uR) / pow(uZoom, .62);
  float r = length(p) + 1e-4;
  float th = atan(p.y, p.x);
  float a = th / TAU;
  float lr = log(r);
  // cisalhamento em espiral: gira mais quanto mais longe
  float as = a + uFx.w * lr * .16 + uT * .035;

  float n1 = nz(vec2(as * 2., lr * .42 - uT * .17)).r;
  float n2 = nz(vec2(as * 3. + n1 * .22, lr * .7 - uT * .31 + .37)).g;
  float n3 = nz(vec2(as * 7. + n2 * .12, lr * 1.3 - uT * .62)).r;
  float body = pow(n1 * n2, 1.5) * 1.9 * exp(-max(r - 1., 0.) * .2);

  // braços em espiral, presos ao giro do olho
  float arm = .5 + .5 * cos(uArms * (th + uAng * .35 + lr * 2.1) + (n1 - .5) * 3.);
  arm = pow(arm, 3.5) * (.25 + n3 * 1.2) * smoothstep(.75, 1.15, r) * exp(-max(r - 1., 0.) * .42);

  // raios na direção de cada braço do emblema
  float ray = .5 + .5 * cos(uArms * (th + uAng));
  ray = (pow(ray, 22.) + pow(ray, 5.) * .16) * (.35 + n3) * smoothstep(.95, 1.3, r) * exp(-max(r - 1., 0.) * .3);

  // ondas concêntricas saindo do olho
  float w = fract(lr * 1.35 - uT * .85 + (n1 - .5) * .03);
  float ring = smoothstep(0., .07, w) * smoothstep(.42, .07, w) * smoothstep(.85, 1.15, r) * exp(-max(r - 1., 0.) * .3);

  // chamas lambendo a borda da íris
  float f = nz(vec2(as * 5., lr * .85 - uT * .75)).g * .62 + nz(vec2(as * 9. + .31, lr * 1.35 - uT * 1.25)).r * .48;
  float d = r - 1.;
  float flame = smoothstep(.12, .85, f * 1.32 - d * 1.05) * smoothstep(-.1, .03, d);

  // riscos de velocidade do mergulho
  float s = nz(vec2(a * 14., lr * .07 - uT * .55)).b;
  float streak = pow(s, 6.) * 5.5 * smoothstep(.5, 1.6, r) * uWarp;

  float halo = exp(-abs(d) * 6.5) * uHalo + exp(-r * r * .35) * .16 * uHalo;
  float x = uE * (body * .6 + arm * uFx.w * 1.15 + ray * uFx.y * 1.5 + ring * uFx.z * .75 + flame * uFx.x * 1.1) + halo + streak;
  float y = uE * (flame * flame * uFx.x * .8 + ray * ray * uFx.y * 1.1 + ring * ring * uFx.z * .55 + arm * arm * uFx.w * .7 + body * n3 * .25) + streak * .5 + halo * halo * .35;
  o = vec4(sqrt(clamp(x * .4, 0., 1.)), sqrt(clamp(y * .4, 0., 1.)), 0., 1.);
}`;

/* ---- o olho, em três versões (themes.js, intro.eye) ----
   Cada uma é um pedaço do shader principal que pinta o olho sobre "col". Só a versão do
   tema em uso é compilada. Dentro dela: p = cena na escala do olho, px = um pixel nessa
   escala, es = escala do olho. */

// 'flat': o emblema do tema como uma lente, borrado pelo giro.
const EYE_FLAT = {
  head: `
vec4 emb(vec2 q, float lod) {
  vec2 uv = vec2(q.x, -q.y) / (2. * ${EMB_MARGIN.toFixed(1)}) + .5;
  return textureLod(uEmb, clamp(uv, 0., 1.), lod);
}`,
  body: `
  if (es > .001 && r < es * 1.45) {
    vec2 q = p / es;
    float lod = max(0., log2(px / es * 512. / ${EMB_MARGIN.toFixed(1)}));
    float j = hash(gl_FragCoord.xy + fract(uT) * 91.) - .5;
    vec4 e = vec4(0.);
    for (int i = 0; i < 10; i++) {
      float b = uAng + uEye.y * ((float(i) + j * .9 + .5) / 10. - .5);
      float c = cos(b), s = sin(b);
      e += emb(mat2(c, s, -s, c) * q, lod);
    }
    e *= .1;
    float rq = length(q);
    float a = atan(q.y, q.x) / TAU;
    float fib = textureLod(uNoise, vec2(a * 11., rq * .22 + .1), 0.).b;                 // fibras da íris
    float bowl = 1. - .5 * smoothstep(.45, 1.02, rq);                                 // escurece na borda
    float lit = .82 + .42 * dot(normalize(vec3(q, 1.1)), normalize(vec3(-.45, .6, .65)));
    vec3 ec = e.rgb * (bowl * lit * (.74 + fib * .62)) * (1.35 + uEye.z * .4);
    // brilho que vaza do desenho (o próprio emblema em mip bem baixo)
    vec3 bloom = emb(q, 5.2).rgb;
    col = col * (1. - e.a) + ec + bloom * (.22 + uEye.z * .3) * (1. - e.a * .85);
    // reflexo de luz úmida no alto do globo
    vec2 h1 = (q - vec2(-.36, .47)) * mat2(.86, .5, -.5, .86);
    float spec = smoothstep(1., .1, length(h1 / vec2(.3, .15)));
    col += vec3(1.) * spec * spec * .5 * e.a;
    col += uS * smoothstep(.09, 0., abs(rq - .985)) * .5 * uEye.z;
  }`
};

// O que os dois olhos em 3D têm em comum: a íris funda, a córnea e a luz.
const EYE_3D = `
uniform vec4 uLook;      // para onde o olho aponta (x, y), transformação do desenho (0..1), brasa nas bordas
uniform int uTaps;       // amostras do borrão do giro (1 = parado)
const vec3 LIGHT = vec3(-.4534, .6045, .6549);
// íris: fibras em duas grossuras que ondulam, criptas escuras, o colarete em volta da
// pupila e a meia-lua de luz do lado oposto ao da lâmpada (a luz que atravessa a córnea)
vec3 iris(vec2 q, vec3 inner, vec3 mid, vec3 outer) {
  float ri = length(q) + 1e-4;
  float a = atan(q.y, q.x) / TAU;
  float w = textureLod(uNoise, vec2(a * 3., ri * .3), 0.).r - .5;
  float f1 = textureLod(uNoise, vec2(a * 4. + w * .07, ri * .11 + .1), 0.).b;
  float f2 = textureLod(uNoise, vec2(a * 9. + w * .05, ri * .2 + .43), 0.).b;
  float cr = textureLod(uNoise, vec2(a * 5. + w * .06, ri * .55 + .2), 0.).g;
  float fib = smoothstep(.12, .9, f1 * .55 + f2 * .45);
  vec3 c = mix(inner, mid, smoothstep(.2, .55, ri + w * .22));
  c = mix(c, outer, smoothstep(.55, .95, ri + w * .1));
  c *= .34 + fib * 1.2;
  c *= 1. - .6 * smoothstep(.45, .95, cr) * smoothstep(.28, .5, ri);
  float cl = (ri - .4 - w * .12) / .05;
  c += inner * exp(-cl * cl) * fib * .55;
  float side = max(dot(q / ri, -normalize(LIGHT.xy)), 0.);
  c *= .8 + 1.5 * side * sqrt(side) * smoothstep(.2, .75, ri);
  return c * (1. - .55 * smoothstep(.35, .0, ri));
}
// córnea: a janela curva refletida no alto, a menor ao lado, e o contraluz embaixo
vec3 cornea(vec2 q, vec2 look) {
  vec2 k = q + look * .12;
  float rk = length(k), an = atan(k.y, k.x);
  float band = smoothstep(.60, .65, rk) * smoothstep(.83, .76, rk);
  float win = smoothstep(.40, .30, abs(an - 2.28)) + smoothstep(.10, .05, abs(an - 1.70)) * .7;
  float low = smoothstep(.9, .1, abs(an + .88)) * smoothstep(.70, .84, rk) * smoothstep(.92, .86, rk);
  float lum = smoothstep(.60, .80, rk);
  return (uP * .55 + .45) * band * win * (.1 + lum * lum) + (uS * .8 + .15) * low * .3;
}`;

// 'globe': um globo ocular. O desenho (intro.relief) é um relevo de obsidiana que flutua
// sobre a íris, com sombra e bordas em brasa, e nasce de outra forma (intro.first).
const EYE_GLOBE = {
  head: `${EYE_3D}
uniform float uRip;       // ondas concêntricas que correm pela íris (intro.fx.ripple)
vec3 rel(vec2 q, float lod) { return textureLod(uEmb, clamp(vec2(q.x, -q.y) / (2. * ${EMB_MARGIN.toFixed(1)}) + .5, 0., 1.), lod).rgb; }
// x = coberto pelo desenho, y = altura. Entre as duas formas o contorno escorre como metal líquido.
vec2 relief(vec2 q, float lod) {
  vec3 t = rel(q, lod);
  float h = mix(t.b, t.g, uLook.z);
  float w = .035 + lod * .05;
  return vec2(mix(smoothstep(.5 - w, .5 + w, h), t.r, smoothstep(.9, 1., uLook.z)), h);
}`,
  body: `
  vec2 q = (p - uLook.xy * .13 * es) / es;
  float rq = length(q);
  if (es > .001 && rq < 1.6) {
    float e1 = px / es;
    float inside = smoothstep(1. + e1, 1. - e1, rq);
    // luz que vaza do olho para a cena
    col += uP * exp(-max(rq - 1., 0.) * 5.5) * (.16 + uEye.z * .2) * (1. - inside);
    if (inside > 0.) {
      float lod = max(0., log2(e1 * 512. / ${EMB_MARGIN.toFixed(1)}));
      float dome = max(0., 1. - rq * rq);
      vec3 N = normalize(vec3(q * .9, sqrt(max(.05, 1. - .81 * rq * rq))));
      vec2 qi = q - uLook.xy * dome * .42;             // a íris fica no fundo: anda mais que o desenho
      vec2 qm = q - uLook.xy * dome * .26;
      vec3 ic = iris(qi / .93, mix(uP, uS, .6) * 1.35, uP * 1.05, uP * .3);
      if (uRip > 0.) {
        // cada onda tem um lado virado para a lâmpada e outro na sombra, como água parada tocada
        float slope = cos(length(qi) * 24. - uT * 7.) * dot(qi / (length(qi) + 1e-3), normalize(LIGHT.xy));
        ic *= 1. + uRip * (.2 + .75 * slope);
        ic += (uS * .7 + .2) * pow(max(slope, 0.), 8.) * uRip * .3;
      }

      // o desenho, borrado pelo giro
      float j = hash(gl_FragCoord.xy + fract(uT) * 91.) - .5;
      float spin = uTaps > 1 ? uEye.y : 0.;
      vec2 m = vec2(0.);
      float sh = 0.;
      vec2 qs = qm + LIGHT.xy * .085;                   // sombra: o desenho visto da lâmpada
      for (int i = 0; i < uTaps; i++) {
        float b = uAng + spin * ((float(i) + j * .9 + .5) / float(uTaps) - .5);
        float c = cos(b), s = sin(b);
        mat2 R = mat2(c, s, -s, c);
        m += relief(R * qm, lod);
        sh += rel(R * qs, max(lod, 3.5)).g;
      }
      m /= float(uTaps); sh /= float(uTaps);
      // inclinação do bisel (some no borrão do giro)
      float ca = cos(uAng), sa = sin(uAng), st = max(.006, e1);
      mat2 R0 = mat2(ca, sa, -sa, ca);
      float lb = max(lod, 1.5);
      float hx = relief(R0 * (qm + vec2(st, 0.)), lb).y - relief(R0 * (qm - vec2(st, 0.)), lb).y;
      float hy = relief(R0 * (qm + vec2(0., st)), lb).y - relief(R0 * (qm - vec2(0., st)), lb).y;
      float held = 1. - smoothstep(.05, .5, abs(uEye.y));
      vec2 g = vec2(hx, hy) / (2. * st) * held;
      // volume largo: a lâmina inteira é abaulada, não só a beirada (o mesmo relevo, bem borrado)
      vec2 gw = vec2(relief(R0 * (qm + vec2(.05, 0.)), 4.6).y - relief(R0 * (qm - vec2(.05, 0.)), 4.6).y,
                     relief(R0 * (qm + vec2(0., .05)), 4.6).y - relief(R0 * (qm - vec2(0., .05)), 4.6).y) * 10. * held;

      // íris: sombra do relevo e brasa que escorre do contorno
      ic *= 1. - .78 * smoothstep(.12, .85, sh);
      float seam = smoothstep(.03, .5, m.y) * (1. - m.x);
      float flow = textureLod(uNoise, vec2(atan(qm.y, qm.x) / TAU * 3., rq * .7 - uT * .35), 0.).g;
      ic += (uS * 1.2 + uP * .5) * seam * seam * (.35 + flow * 1.2) * uLook.w;

      // obsidiana: quase preta, com o céu do tema refletido, brilho duro e o fio de luz no bisel
      vec3 n = normalize(N + vec3(-g * .05, 0.));
      vec3 rf = reflect(vec3(0., 0., -1.), n);
      float sky = smoothstep(-.1, 1., rf.y * .7 - rf.x * .5);
      float glint = pow(max(dot(rf, LIGHT), 0.), 220.);
      float bev = smoothstep(1., .55, m.y) * smoothstep(0., 4., length(g));
      float lit = max(dot(g / (length(g) + 1e-3), -LIGHT.xy), 0.);      // o lado do bisel virado para a lâmpada
      float side = dot(gw, -LIGHT.xy), belly = smoothstep(.5, 1., m.y);
      vec3 mc = uP * .012 + uP * sky * sky * .11 + (uS * .85 + .15) * glint * .7
              + uP * belly * (.20 * smoothstep(.3, 3., side) + .035 * smoothstep(.3, 3., -side))
              + uS * belly * .10 * pow(smoothstep(1., 4., side), 2.)
              + uP * bev * (.04 + .9 * lit * lit) * (.6 + uLook.w * .5);
      vec3 ec = mix(ic, mc, m.x);

      // a pupila: um poço no meio do desenho. O fundo é preto e as paredes ardem; ela fica mais
      // funda que a íris, então anda mais que tudo quando o olho se mexe
      float pup = smoothstep(.21, .17, length(qm)) * (1. - m.x) * uLook.z;
      if (pup > 0.) {
        vec2 qp = (q - uLook.xy * dome * .5) / .187;
        float rp = length(qp);
        float fp = textureLod(uNoise, vec2(atan(qp.y, qp.x) / TAU * 7., rp * .22 - uT * .12), 0.).b;
        vec3 pc = mix(uS * .75 + uP * .7, uP * .8, smoothstep(.42, .8, rp)) * (.22 + fp * 1.15);
        pc *= smoothstep(.36, .66, rp);                                                // o fundo
        pc *= 1. - .75 * smoothstep(-.1, .9, dot(qp, normalize(LIGHT.xy))) * smoothstep(.45, 1., rp);  // sombra da beirada
        ec = mix(ec, pc, pup);
      }

      // limbo escuro e, por fora dele, a borda inteira do olho: um aro esmaltado
      ec *= 1. - .6 * smoothstep(.82, .91, rq);
      float t = clamp((rq - .952) / .048, -1., 1.);
      vec3 rn = normalize(vec3(q / max(rq, 1e-3) * t, sqrt(max(.02, 1. - t * t))));
      float rl = max(dot(rn, LIGHT), 0.);
      float rh = max(dot(reflect(vec3(0., 0., -1.), rn), LIGHT), 0.);
      vec3 rc = uP * (.09 + 1.05 * rl * rl) + (uS * .4 + .6) * (pow(rh, 30.) * 1.6 + pow(rh, 5.) * .06);
      ec = mix(ec, rc, smoothstep(.9 - e1, .9 + e1, rq));

      ec *= 1.25 + uEye.z * .45;
      ec += cornea(q, uLook.xy) * .8;
      ec += uS * pow(max(1. - N.z, 0.), 2.5) * .35 * uEye.z;
      col = mix(col, ec, inside);
    }
  }`
};

// 'wheel': o leme do Mahoraga modelado em 3D (campo de distância, traçado raio a raio):
// aro entre dois cordões, oito raios torneados que passam do aro e viram manoplas, e o cubo
// com a joia no meio. Laca preta com ferragens de ouro, flutuando sobre a íris dourada, que
// recebe a sombra dele.
const EYE_WHEEL = {
  head: `${EYE_3D}
const float CAM = 4.4;   // distância da câmera
const float LIFT = .20;  // altura do leme sobre a íris
const float WK = .88;    // escala do leme: com a perspectiva, as manoplas param antes do aro do olho
float ell(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / b; }
float bump(float x, float c, float w) { x = (x - c) / w; return exp(-x * x); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
// medidas do emblema (themes.js) divididas pelo raio do disco, 15,5
float wheel(vec3 p) {
  float l = length(p.xy);
  float a = atan(p.y, p.x);
  float k = TAU / 8.;
  float f = mod(a + k * .5, k) - k * .5;
  vec3 q = vec3(l * cos(f), l * sin(f), p.z);                       // um raio só, deitado em +x
  float x = q.x, yz = length(q.yz);
  // aro: miolo chato entre dois cordões redondos
  vec2 b = abs(vec2(l - .505, p.z)) - vec2(.05, .030);
  float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .010;
  d = min(d, length(vec2(l - .552, p.z)) - .040);
  d = min(d, length(vec2(l - .458, p.z)) - .036);
  // raio torneado, do cubo até o aro, e o pescoço da manopla
  float s = max(yz - (.036 + .016 * bump(x, .325, .05) + .012 * bump(x, .40, .02)), abs(x - .32) - .13);
  s = min(s, max(yz - (.036 + .018 * bump(x, .60, .018)), abs(x - .66) - .10));
  // colarinho: um disco de borda redonda
  vec2 c = abs(vec2(x - .660, yz)) - vec2(.004, .066);
  s = min(s, length(max(c, 0.)) + min(max(c.x, c.y), 0.) - .014);
  // manopla em forma de pera e a ponta
  float h = ell(q - vec3(.800, 0., 0.), vec3(.088, .112, .112));
  h = smin(h, length(q.yz) - .050 + max(0., abs(x - .72) - .03), .06);
  h = smin(h, length(q - vec3(.898, 0., 0.)) - .032, .035);
  s = min(s, h);
  d = min(d, s * .82);
  // cravos do aro, entre os raios
  float f2 = mod(a, k) - k * .5;
  d = min(d, length(vec3(l * cos(f2) - .505, l * sin(f2), p.z - .036)) - .026);
  // cubo: prato, anel e a cúpula
  vec2 g = abs(vec2(l, p.z)) - vec2(.195, .045);
  d = min(d, length(max(g, 0.)) + min(max(g.x, g.y), 0.) - .015);
  d = min(d, length(vec2(l - .190, p.z - .035)) - .032);
  return min(d, length(p - vec3(0., 0., -.03)) - .150);
}
// 1 = peça de ouro, 0 = laca preta (miolo do aro, raios e bojo das manoplas)
float gilded(vec3 p, float l) {
  float g = smoothstep(.030, .036, abs(l - .505)) * step(l, .60) * step(.425, l);     // cordões
  g = max(g, smoothstep(.638, .642, l) * smoothstep(.682, .678, l));                      // colarinho
  g = max(g, smoothstep(.590, .592, l) * smoothstep(.612, .610, l));
  g = max(g, smoothstep(.880, .884, l));                                                 // ponta
  g = max(g, smoothstep(.225, .222, l));                                                 // cubo
  g = max(g, smoothstep(.385, .388, l) * step(l, .43));
  return max(g, step(.050, p.z) * step(abs(l - .505), .03));                              // cravos
}
// o ambiente refletido no ouro: chão escuro, céu quente e duas lâmpadas compridas
vec3 gold(vec3 r) {
  float up = r.y * .8 - r.x * .42 + r.z * .12;
  vec3 c = mix(uS * vec3(.17, .10, .05), mix(uP, uS, .4) * .8, smoothstep(-.6, .5, up));
  c = mix(c, uP * 1.2 + vec3(.12, .14, .10), smoothstep(.3, .85, up));
  float k1 = smoothstep(.16, .05, abs(up - .62)) * smoothstep(1., .3, abs(r.x * .8 + r.y * .42));
  float k2 = smoothstep(.09, .02, abs(up + .28)) * smoothstep(.9, .2, abs(r.x * .8 + r.y * .42 - .2));
  return c + vec3(1., .93, .68) * (k1 * 1.3 + k2 * .35);
}`,
  // ouro escuro é âmbar, não verde-oliva: quanto mais escuro, mais o tom puxa para o laranja
  grade: `
  col.g *= mix(.70, 1., smoothstep(0., .95, max(col.r, col.g)));`,
  body: `
  float ry = length(p) / max(es, 1e-3);
  bool gone = uHole.x > 0. && r < uHole.x * .86;       // já é o buraco do portal
  if (es > .001 && ry < 1.75 && !gone) {
    float e1 = px / es;
    vec2 q0 = p / es;
    vec2 q = q0 - uLook.xy * .06;
    float rq = length(q);
    float inside = smoothstep(1. + e1, 1. - e1, rq);
    col += uP * exp(-max(rq - 1., 0.) * 5.5) * (.10 + uEye.z * .16) * (1. - inside);

    // base do leme: inclinado conforme uLook, girando em volta do próprio eixo
    float cx = cos(uLook.y), sx = -sin(uLook.y), cy = cos(uLook.x), sy = sin(uLook.x);
    mat3 M = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
    vec3 c0 = vec3(0., 0., LIFT);

    if (inside > 0.) {
      vec3 N = normalize(vec3(q * .9, sqrt(max(.05, 1. - .81 * rq * rq))));
      vec2 qi = q - uLook.xy * max(0., 1. - rq * rq) * .3;
      vec3 ic = iris(qi / .93, uP * 1.25 + uS * .4, uP * 1.25, mix(uP, uS, .6) * .85) * 1.1;
      // sombra: do ponto da íris até a altura do leme, na direção da luz
      vec3 g0 = vec3(q, -.10 * rq * rq);
      vec3 ps = (g0 + LIGHT * ((LIFT - g0.z) / LIGHT.z) - c0) * M;
      float ca = cos(uAng), sa = sin(uAng);
      ps.xy = mat2(ca, sa, -sa, ca) * ps.xy;
      ic *= mix(.2, 1., smoothstep(-.03, .10, wheel(ps / WK)));
      ic *= 1. - .75 * smoothstep(.80, .905, rq);
      float t = clamp((rq - .952) / .048, -1., 1.);
      vec3 rn = normalize(vec3(q / max(rq, 1e-3) * t, sqrt(max(.02, 1. - t * t))));
      vec3 rc = gold(reflect(vec3(0., 0., -1.), rn)) * .8;
      ic = mix(ic, rc, smoothstep(.9 - e1, .9 + e1, rq));
      ic += uS * pow(max(1. - N.z, 0.), 2.5) * .3 * uEye.z;
      col = mix(col, ic * (1.2 + uEye.z * .4) + cornea(q, uLook.xy) * .22, inside);
    }

    // o leme: alguns raios de luz por pixel, espalhados dentro dele e ao longo do passo
    if (ry < 1.1) {
    vec3 acc = vec3(0.);
    float cov = 0.;
    // ruído ordenado: o borrão de poucas amostras fica liso, sem cara de areia
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    vec3 ro0 = (vec3(0., 0., CAM) - c0) * M / WK;
    for (int n = 0; n < uTaps; n++) {
      float b = uTaps > 1 ? uAng + uEye.y * .5 * ((float(n) + j) / float(uTaps) - .5) : uAng;
      vec2 aa = uTaps > 1 ? (vec2(float(n & 1), float((n >> 1) & 1)) - .5) * .5 * e1 : vec2(0.);
      vec3 rd0 = normalize(vec3(q0 + aa, -CAM)) * M;
      float ca = cos(b), sa = sin(b);
      mat2 R = mat2(ca, sa, -sa, ca);
      vec3 ro = vec3(R * ro0.xy, ro0.z), rd = vec3(R * rd0.xy, rd0.z);
      // só entre os dois planos que encostam na peça
      float t = (.14 - ro.z) / rd.z, far = (-.16 - ro.z) / rd.z;
      float best = 1e3, tb = t;
      for (int i = 0; i < 30; i++) {
        float d = wheel(ro + rd * t);
        if (d < best) { best = d; tb = t; }
        if (d < .0012 || t > far) break;
        t += max(d * .92, .0015);
      }
      float w = smoothstep(e1 * 1.4 + .0012, .0012, best);
      if (w <= 0.) continue;
      vec3 P = ro + rd * tb;
      vec2 h = vec2(.0022, -.0022);
      vec3 nn = normalize(h.xyy * wheel(P + h.xyy) + h.yyx * wheel(P + h.yyx) + h.yxy * wheel(P + h.yxy) + h.xxx * wheel(P + h.xxx));
      float ao = clamp(.35 + wheel(P + nn * .05) * 9. , 0., 1.) * clamp(.4 + wheel(P + nn * .13) * 4.6, 0., 1.);
      // volta para o espaço da câmera, onde a luz fica parada enquanto a roda gira
      vec3 nc = M * vec3(nn.xy * R, nn.z);
      vec3 vc = M * vec3(rd.xy * R, rd.z);
      float l = length(P.xy);
      vec3 rf = reflect(vc, nc);
      vec3 c = gold(rf);
      float df = max(dot(nc, LIGHT), 0.);
      float fr = 1. - clamp(nc.z, 0., 1.);
      c = c * (.42 + .75 * df) + uS * .05;
      // miolo do aro, raios e manoplas em laca preta; entre os cordões, tracinhos de ouro embutidos
      float at = atan(P.y, P.x) / TAU, fk = abs(fract(at * 8.) - .5);
      float inlay = smoothstep(.022, .015, abs(l - .505)) * smoothstep(.5, .9, nn.z) * smoothstep(.10, .12, fk) * smoothstep(.42, .40, fk)
                  * smoothstep(.17, .22, abs(fract(at * 64.) - .5));
      float gi = max(gilded(P, l), inlay * .8);
      float sky = smoothstep(-.2, 1., rf.y * .7 - rf.x * .5);
      vec3 lac = uS * .012 + uS * sky * sky * .16 + (uP * .6 + .4) * pow(max(dot(rf, LIGHT), 0.), 60.) * 1.3 + uS * fr * fr * fr * .5;
      c = mix(lac, c, gi);
      // joia no meio do cubo: a pupila
      float gem = smoothstep(.108, .100, l) * step(0., P.z);
      vec3 gc = uS * .02 + (uS * .7 + .4) * pow(max(dot(rf, LIGHT), 0.), 22.) + uS * pow(fr, 1.6) * 1.1;
      c = mix(c, gc, gem);
      c *= mix(1., ao, .8 * (1. - gem));
      acc += c * w; cov += w;
    }
    acc /= float(uTaps); cov /= float(uTaps);
    col = col * (1. - cov) + acc * (1.3 + uEye.z * .5);
    }
    col += uS * uLook.w * exp(-abs(length(q0) - .47) * 9.) * .3;
  }`
};

/* ---- passada 2: olho, pálpebras, nome e portal ---- */
const fragMain = (EYE) => `${COMMON}
uniform sampler2D uEnergy, uEmb, uWord;
uniform vec2 uRes;
uniform vec3 uP, uS;     // cor principal e cor de detalhe do tema
uniform vec4 uLid;       // altura da abertura, meia largura, expoente, 1 = lá dentro está o olho (0 = a área de trabalho)
uniform vec4 uRim;       // brilho da borda das pálpebras, afinamento, linha de luz, escurecimento da área de trabalho
uniform vec4 uEye;       // escala do olho, borrão do giro (rad), brilho da íris, clarão
uniform vec4 uTxt;       // entrada do nome (0..1), glitch, brilho que passa, entrada do nome do tema
uniform vec2 uHole;      // raio do portal (na escala do olho), brilho da borda
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
${EYE.head}
// nome: a textura tem duas linhas (ULTRON em cima, o tema embaixo)
const vec2 WS = vec2(3.7, .925);          // tamanho na escala do olho
float word(vec2 uv, float lod) {
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return 0.;
  return textureLod(uWord, uv, lod).a;
}
// centelhas em grade log-polar, voando para fora
float sparks(vec2 p, float n, float sp, float seed) {
  float a = atan(p.y, p.x) / TAU, lr = log(length(p) + 1e-4);
  vec2 g = vec2(a * n, lr * n * .16 - uT * sp);
  vec2 id = floor(g), f = fract(g) - .5;
  id.x = mod(id.x, n);
  float h = hash(id + seed);
  vec2 off = vec2(hash(id + seed + 7.1), hash(id + seed + 3.7)) - .5;
  f -= off * vec2(.8, .4);
  f.y *= .17;                              // riscos finos na direção do voo
  float w = .03 + .05 * hash(id + seed + 1.9);
  return smoothstep(w, 0., length(f)) * step(.62, h) * (.55 + .45 * sin(uT * 22. * h + h * 40.)) * 1.5;
}
void main() {
  vec2 p0 = (gl_FragCoord.xy - uC) / uR;   // tela, na escala do olho
  vec2 pw = warp(p0);
  vec2 p = pw / uZoom;                      // cena, já com o mergulho
  float r = length(p) + 1e-4;
  float px = 1. / (uR * uZoom);             // um pixel na escala da cena
  vec2 uvS = gl_FragCoord.xy / uRes;
  vec2 bend = (pw - p0) * uR / uRes;
  vec2 en = texture(uEnergy, uvS).xy;
  en = en * en * 2.5;

  // fundo: energia do tema sobre preto
  vec3 col = uP * en.x + uS * en.y + vec3(1.) * max(en.y - 1.1, 0.) * .5;
  col += (uS * .8 + .35) * (sparks(pw / pow(uZoom, .8), 46., .75, 1.) + sparks(pw / pow(uZoom, .8), 30., .5, 9.) * .8) * smoothstep(.95, 1.35, r) * uEye.z * 1.6;

  // olho
  float es = uEye.x;
${EYE.body}

  // clarão da travada e anel da onda de choque
  float rs = length(p0);
  float sh = (rs - uShock.x) / uShock.z;
  col += (uS * .9 + .25) * exp(-sh * sh * 5.) * uShock.w;
  col += uP * exp(-abs(sh) * 1.3) * uShock.w * .5;
  col += (uP * .7 + uS * .35 + .12) * uEye.w * exp(-rs * .55);

  // nome ULTRON: fatias que deslizam, fantasmas nas cores do tema, brilho que passa
  if (uTxt.x > 0.) {
    vec2 uv = (p - vec2(0., -1.72)) / WS;
    uv = vec2(uv.x + .5, .5 - uv.y);
    if (uv.y > -.35 && uv.y < 1.35 && uv.x > -.4 && uv.x < 1.4) {
      float row = floor(uv.y * 26.);
      float h = hash(vec2(row, 3.3)), h2 = hash(vec2(row, floor(uT * 26.)));
      float k = clamp(uTxt.x * 1.7 - h * .7, 0., 1.);
      k = 1. - pow(1. - k, 4.);
      float dx = (1. - k) * (h < .5 ? -1. : 1.) * .55 + (h2 - .5) * step(.62, hash(vec2(row, floor(uT * 26.) + 5.))) * uTxt.y * .16;
      float sp = .0022 + uTxt.y * .016;
      vec2 u = uv + vec2(dx, 0.);
      float top = step(uv.y, .66);
      float sub = 1. - top;
      float vis = top * smoothstep(0., .5, k) + sub * smoothstep(0., .12, uTxt.w * 1.15 - abs(uv.x - .5) * 2.);
      float lodW = max(0., log2(px * 2048. / WS.x));
      float m0 = word(u, lodW), m1 = word(u + vec2(sp, 0.), lodW), m2 = word(u - vec2(sp, 0.), lodW);
      float gl = word(uv + vec2(dx * .5, 0.), 5.) * .8 + word(uv, 6.5) * .7;
      vec3 fill = mix(vec3(1.), mix(uP, vec3(1.), .45), smoothstep(.22, .6, uv.y) * .7) * 2.4;
      fill = mix(fill, mix(uS, vec3(1.), .35) * 2., sub);
      float sw = (uv.x - uTxt.z + (uv.y - .3) * .12) * 11.;
      float sweep = exp(-sw * sw);
      // sombra atrás das letras: colada nelas e uma mancha larga e suave (há temas com um
      // raio de luz passando bem ali)
      float plate = smoothstep(.62, .12, abs(uv.x - .5)) * smoothstep(.6, .1, abs(uv.y - .62)) * uTxt.w;
      col *= (1. - m0 * vis) * (1. - clamp(gl, 0., 1.) * vis * .55) * (1. - plate * .7);
      col += (uP * max(m1 - m0, 0.) * 1.5 + uS * max(m2 - m0, 0.) * 1.5) * vis;
      col += fill * m0 * vis * (1. + sweep * .9) + uS * sweep * gl * vis * .8;
      col += uP * gl * vis * .55;
    }
  }

  // pálpebras (a inclinação some no canto do olho, para o brilho passar dele sem emenda)
  float ab = 1. - (pw.x * pw.x) / (uLid.y * uLid.y);
  float oy = ab > 0. ? uLid.x * pow(ab, uLid.z) : 0.;
  float slope = ab > .001 ? uLid.x * uLid.z * pow(ab, uLid.z - 1.) * 2. * abs(pw.x) / (uLid.y * uLid.y) * smoothstep(0., .3, ab) : 0.;
  float yy = pw.y > 0. ? pw.y * 1.08 : -pw.y;
  float ld = (yy - oy) / sqrt(1. + min(slope * slope, 60.));
  float aa = 1.2 / uR;
  float open = smoothstep(aa, -aa, ld);
  float beyond = exp(-max(-ab, 0.) * uLid.y * .8);
  float run = .5 + .5 * cos(pw.x * 2.1 - sign(pw.y) * uT * 11.);
  float rim = (exp(-abs(ld) * uRim.y) * (.45 + run * run * 1.2) + exp(-abs(ld) * uRim.y * .22) * .2) * uRim.x * beyond;
  // a sombra da pálpebra cai sobre o globo
  float shade = 1. - .75 * exp(min(ld, 0.) * 5.) * uLid.w * smoothstep(5., 1.5, uLid.x);
  vec3 lidc = uP * (.012 + en.x * .05 + .1 * exp(-max(ld, 0.) * 2.2) * uRim.x);
  float alpha = 1.;
  if (uLid.w > .5) col = mix(lidc, col * shade, open);
  else {
    // fechando sobre a área de trabalho: só as pálpebras são opacas
    alpha = mix(1., uRim.w, open);
    col = lidc * (1. - open);
  }
  col += mix(uP, uS + .25, smoothstep(.55, 1.2, rim)) * rim;

  // linha de luz do encontro das pálpebras
  float ln = exp(-abs(p0.y) * uR * .55) + exp(-abs(p0.y) * uR * .07) * .28;
  ln *= exp(-abs(p0.x) * .42) * uRim.z;
  col += (mix(uP, vec3(1.), .55)) * ln * 1.6 + uP * exp(-dot(p0 * vec2(.5, 2.4), p0 * vec2(.5, 2.4))) * uRim.z * .55;

  // portal: um buraco de borda em brasa que começa na pupila e engole a tela
  if (uHole.x > 0.) {
    float a = atan(p.y, p.x) / TAU;
    float nn = textureLod(uNoise, vec2(a * 4., uT * .22), 0.).r * .6 + textureLod(uNoise, vec2(a * 11., -uT * .35), 0.).g * .4;
    float hr = uHole.x * (.86 + nn * .3);
    float e = (r - hr) / uHole.x;
    float cut = smoothstep(0., .035 + px * 2. / uHole.x, e);
    float burn = exp(-max(e, 0.) * 7.) * uHole.y;
    col = col * cut + (uP * 1.1 + uS * burn * .9 + burn * burn * .35) * burn * cut;
    // um resto de luz ainda entra pelo buraco
    col += uP * exp(-max(-e, 0.) * 9.) * uHole.y * .22 * (1. - cut);
    alpha *= cut;
  }

  // cor final do tema e revelação de filme pelo canal mais forte: o ouro continua ouro (canal a canal ele
  // viraria limão) e só o que estoura de verdade vai para o branco
${EYE.grade || ''}
  float m = max(max(col.r, col.g), max(col.b, 1e-4));
  float tone = 1. - exp(-m * 1.45);
  col = mix(col / m * tone, vec3(tone), smoothstep(1.3, 5., m) * .75);
  vec2 v = uvS - .5;
  col *= 1. - dot(v, v) * .55 * alpha;
  col += (hash(gl_FragCoord.xy + uT) - .5) / 200. * alpha;     // disfarça degraus nos escuros
  col = max(col, 0.);
  o = vec4(col, clamp(alpha, 0., 1.));                          // alfa pré-multiplicado: luz sem alfa soma
}`;

/* ---------------------------------------------------------------- utilidades ---- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => x * x * (3 - 2 * x);
const outExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const outCubic = (x) => 1 - Math.pow(1 - x, 3);
const inCubic = (x) => x * x * x;
const outBack = (x, s = 1.5) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const pulse = (t, at, decay) => (t < at ? 0 : Math.exp(-(t - at) * decay));

// textura de ruído que se repete sem emenda: r = nuvens, g = cristas, b = grão fino
function noiseTexture(n) {
  let s = 1234567;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const lat = Array.from({ length: 3 }, () => Float32Array.from({ length: 64 * 64 }, rnd));
  const val = (L, x, y, c) => {                      // ruído de valor com período c
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = smooth(x - xi), fy = smooth(y - yi);
    const x0 = xi % c, x1 = (xi + 1) % c, y0 = (yi % c) * 64, y1 = ((yi + 1) % c) * 64;
    const a = L[y0 + x0] + (L[y0 + x1] - L[y0 + x0]) * fx;
    const b = L[y1 + x0] + (L[y1 + x1] - L[y1 + x0]) * fx;
    return a + (b - a) * fy;
  };
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    let f = 0, g = 0, amp = 0.5;
    for (let c = 4; c <= 64; c *= 2) {
      f += amp * val(lat[0], u * c, v * c, c);
      g += amp * (1 - Math.abs(2 * val(lat[1], u * c, v * c, c) - 1));
      amp *= 0.5;
    }
    const i = (y * n + x) * 4;
    px[i] = clamp((f - 0.22) * 1.75) * 255;
    px[i + 1] = clamp((g - 0.3) * 1.55) * 255;
    px[i + 2] = val(lat[2], u * 32, v * 32, 32) * 255;
    px[i + 3] = 255;
  }
  return px;
}

/* ---------------------------------------------------------------- WebGL ---- */
let gl = null;
let canvas = null;
let progE = null;
let progM = null;
let eyeKind = null;                // versão do olho que está compilada em progM
let fbo = null;
let texE = null;
let texNoise = null;

function program(frag) {
  const pr = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(pr, sh);
  }
  gl.bindAttribLocation(pr, 0, 'pos');
  gl.linkProgram(pr);
  return pr;
}

function finishProgram(pr) {
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(pr).map((s) => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(`shader: ${gl.getProgramInfoLog(pr)} ${logs}`);
  }
  const u = {};
  const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(pr, i);
    u[name] = gl.getUniformLocation(pr, name);
  }
  return { pr, u };
}

function texture(unit, src, { w, h, mips, repeat } = {}) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (src === null || ArrayBuffer.isView(src)) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}

const EYES = { flat: EYE_FLAT, globe: EYE_GLOBE, wheel: EYE_WHEEL };

// O que não depende do layout: roda assim que a página começa a carregar.
function init(cv, eye) {
  canvas = cv;
  gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('sem WebGL2');
  const e = program(FRAG_ENERGY);        // os dois compilam em paralelo
  eyeKind = EYES[eye] ? eye : 'flat';
  const m = program(fragMain(EYES[eyeKind]));
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  texNoise = texture(0, noiseTexture(256), { w: 256, h: 256, repeat: true });
  progE = finishProgram(e);
  progM = finishProgram(m);
}

/* ---------------------------------------------------------------- roteiro ---- */
let S = null;                // cena: tamanho, centro, cores, efeitos do tema
let time = 0;
let ang = 0;                 // giro acumulado do emblema
let blur = 0;
let skipped = false;

function size(scale) {
  S.scale = scale;
  canvas.width = Math.round(S.w * scale);
  canvas.height = Math.round(S.h * scale);
  S.lw = Math.max(2, Math.round(canvas.width * LOW));
  S.lh = Math.max(2, Math.round(canvas.height * LOW));
  if (texE) gl.deleteTexture(texE);
  if (fbo) gl.deleteFramebuffer(fbo);
  texE = texture(1, null, { w: S.lw, h: S.lh });
  fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texE, 0);
}

// Giro do olho. 'whip': acelera até um borrão e trava com um tranco elástico.
// 'evolve': igual, mas começa devagar, para dar tempo de ver a primeira forma do desenho.
// 'step': a roda anda um braço por vez, cada passo com um baque.
const STEPS = [0.62, 0.84, 1.02, T.lock, 1.72];
function angleAt(t) {
  const lk = t - T.lock;
  if (S.spin === 'step') {
    const step = (Math.PI * 2) / S.arms;
    let a = 0;
    for (const at of STEPS) a += outBack(seg(t, at - 0.02, at + 0.17), 2.4) * step * (at === T.lock ? 2 : 1);
    return a + Math.max(0, t - T.dive) * 2.2;
  }
  const up = Math.max(0, Math.min(t, T.lock) - T.open);
  const spun = S.spin === 'evolve'
    ? 1.5 * up + 52 * up ** 4
    : 6 * up + 40 * up * up;                                       // acelera sem parar até travar
  const kick = lk > 0 ? Math.sin(lk * 21) * Math.exp(-lk * 6.5) * 0.34 : 0;
  const calm = lk > 0 ? 0.5 * lk + Math.max(0, t - T.dive) * 2.2 : 0;
  return spun + kick + calm;
}

// Para onde o olho 3D aponta (rad). O globo olha para os lados, como quem acorda, e encara
// a tela na travada; o leme chega deitado e balança a cada passo, como uma peça pesada.
function lookAt(t) {
  const lk = t - T.lock;
  const out = 1 - smooth(seg(t, T.dive - 0.1, T.dive + 0.25));      // no mergulho, reto para a pupila
  const ember = pulse(t, T.lock, 2.6) + 0.35 * smooth(seg(t, T.open, T.lock));
  if (eyeKind === 'wheel') {
    const rise = 1 - outCubic(seg(t, T.open, T.lock - 0.1));
    let x = 0.62 * rise + 0.24, y = -1.05 * rise - 0.16;
    for (const at of STEPS) {
      const d = t - at - 0.1;
      if (d > 0) { const k = Math.exp(-d * 7) * (at === T.lock ? 0.34 : 0.17); x -= Math.sin(d * 19) * k; y += Math.cos(d * 17) * k * 0.7; }
    }
    if (lk > 0) { x += 0.10 * Math.sin(lk * 1.7); y += 0.07 * Math.sin(lk * 2.3); }
    return [x * out, y * out, 1, ember];
  }
  const dart = (at) => smooth(seg(t, at, at + 0.07));
  let x = lerp(lerp(lerp(0, -0.62, dart(0.64)), 0.58, dart(0.82)), 0, dart(1.0));
  let y = lerp(lerp(lerp(0, 0.16, dart(0.64)), -0.1, dart(0.82)), 0, dart(1.0));
  if (lk > 0) { x += 0.13 * Math.sin(lk * 1.9) * smooth(seg(lk, 0.15, 0.6)); y += 0.08 * Math.sin(lk * 2.6) * smooth(seg(lk, 0.15, 0.6)); }
  return [x * out, y * out, smooth(seg(t, T.lock - 0.2, T.lock + 0.03)), ember];
}

function draw(t) {
  const { width: w, height: h } = canvas;
  const cx = S.cx * S.scale;
  const cy = h - S.cy * S.scale;
  const R = S.r * S.scale;
  const lk = t - T.lock;
  const dive = seg(t, T.dive, T.end);
  const zoom = Math.exp(4.7 * (0.12 * dive + 0.88 * inCubic(dive)));

  // pálpebras: altura da abertura, meia largura, curva
  const ym = (Math.max(S.cy, S.h - S.cy) / S.r) * 1.9;
  const xm = (Math.max(S.cx, S.w - S.cx) / S.r) * 1.75;
  let lid;
  if (t < T.open) lid = [ym * (1 - smooth(seg(t, 0, T.close)) ** 0.8), xm, 1, 0];
  else {
    const k = outBack(seg(t, T.open, T.lock - 0.1), 1.1);
    const b = outExpo(seg(t, T.lock - 0.03, T.lock + 0.5));       // na travada elas somem da tela
    const squint = 0.13 * Math.exp(-(((t - 1.1) / 0.07) ** 2));  // aperta o olho antes de abrir de vez
    lid = [lerp(1.16 * k - squint, ym * 2.2, b), lerp(lerp(1.3, 2.15, k), xm * 2.4, b), lerp(1.14, 1, b), 1];
  }
  const closing = t < T.open ? smooth(seg(t, 0, 0.16)) : 1;
  const rim = [closing * lerp(1.15, 0, seg(t, T.lock, T.lock + 0.3)), 26, 0, 0.55 * seg(t, 0, T.close)];
  rim[2] = t < T.close - 0.05 ? 0 : (0.35 + 1.5 * pulse(t, T.close - 0.05, 7)) * (1 - smooth(seg(t, T.open + 0.02, T.open + 0.26)));
  // a linha falha como um letreiro antes de abrir
  if (t > T.close + 0.05 && t < T.open) rim[2] *= Math.sin(t * 160) > -0.35 ? 1 : 0.35;

  const beats = S.spin === 'step' ? STEPS.reduce((a, at) => a + pulse(t, at + 0.05, 13) * (at === T.lock ? 0 : 0.3), 0) : 0;
  const energy = smooth(seg(t, T.open, T.lock)) * 0.75 + pulse(t, T.lock, 3.4) * 0.9 + 0.35 * seg(t, T.lock, T.lock + 0.3) + dive * 0.5 + beats;
  const sr = lk > 0 ? outCubic(seg(t, T.lock, T.lock + 0.75)) * 7.5 : 0.001;
  const s2 = lk > 0 ? pulse(t, T.lock, 4.2) : 0;
  const shock = [sr, s2 * 0.42, 0.34 + sr * 0.05, s2 * 1.5];
  const eye = [
    t < T.open ? 0 : lerp(0.35, 1, outBack(seg(t, T.open, T.lock), 1.4)) * (1 + 0.09 * pulse(t, T.lock, 7) + 0.012 * Math.sin(t * 9)),
    blur,
    seg(t, T.open, T.open + 0.3) * (0.55 + 0.9 * pulse(t, T.lock, 3) + beats),
    pulse(t, T.lock, 7.5) * 0.85 + beats * 0.35
  ];
  const glitch = lk > 0 ? Math.exp(-lk * 5.5) + 0.8 * Math.exp(-(((t - 1.78) / 0.045) ** 2)) + dive * 1.6 : 0;
  const txt = [seg(t, T.lock - 0.02, T.lock + 0.34), glitch, lerp(-0.35, 1.45, smooth(seg(t, T.lock + 0.22, T.lock + 0.85))), smooth(seg(t, T.lock + 0.2, T.lock + 0.6))];
  const hole = [t < T.portal - 0.1 ? 0 : 0.24 * outCubic(seg(t, T.portal - 0.1, T.portal + 0.36)), 1.5];

  const set = (P, pass) => {
    const u = P.u;
    gl.useProgram(P.pr);
    gl.uniform2f(u.uC, cx * pass, cy * pass);
    gl.uniform1f(u.uR, R * pass);
    gl.uniform1f(u.uT, t);
    gl.uniform1f(u.uZoom, zoom);
    gl.uniform1f(u.uAng, ang);
    gl.uniform4fv(u.uShock, shock);
    gl.uniform1i(u.uNoise, 0);
    return u;
  };

  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.viewport(0, 0, S.lw, S.lh);
  let u = set(progE, S.lw / w);
  gl.uniform4fv(u.uFx, S.fx);
  gl.uniform1f(u.uArms, S.arms);
  gl.uniform1f(u.uE, energy);
  gl.uniform1f(u.uWarp, 0.25 * pulse(t, T.lock, 2.2) + smooth(seg(t, T.dive - 0.15, T.dive + 0.35)) * 1.5);
  gl.uniform1f(u.uHalo, eye[2] * 0.6);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  u = set(progM, 1);
  gl.uniform1i(u.uEnergy, 1);
  gl.uniform1i(u.uEmb, 2);
  gl.uniform1i(u.uWord, 3);
  gl.uniform2f(u.uRes, w, h);
  gl.uniform3fv(u.uP, S.p);
  gl.uniform3fv(u.uS, S.s);
  gl.uniform4fv(u.uLid, lid);
  gl.uniform4fv(u.uRim, rim);
  gl.uniform4fv(u.uEye, eye);
  if (u.uLook) gl.uniform4fv(u.uLook, lookAt(t));
  // amostras por pixel. O globo só precisa delas para o borrão do giro; o leme, também
  // parado (os frisos finos serrilham). No mergulho uma basta: ele enche a tela e tudo corre.
  const still = Math.abs(blur) < 0.012;
  const taps = eyeKind === 'wheel' ? (t >= T.dive + 0.1 ? 1 : still ? 4 : 8) : still || zoom > 1.5 ? 1 : 10;
  if (u.uTaps) gl.uniform1i(u.uTaps, taps);
  if (u.uRip) gl.uniform1f(u.uRip, S.fx[2]);
  gl.uniform4fv(u.uTxt, txt);
  gl.uniform2fv(u.uHole, hole);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// Quanto a placa de vídeo leva num quadro com o olho parado e num do mergulho, quando ele
// enche a tela: decide a resolução antes de começar.
function benchmark() {
  const one = new Uint8Array(4);
  const time = (t) => {
    let best = Infinity;
    for (let i = 0; i < 4; i++) {
      const t0 = performance.now();
      ang = i;
      draw(t + i * 0.01);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);     // espera a placa terminar
      if (i) best = Math.min(best, performance.now() - t0);         // a primeira inclui a preparação
    }
    return best;
  };
  const ms = { calm: time(T.lock + 0.12), dive: eyeKind === 'flat' ? 0 : time(T.dive + 0.6) };
  // não deixa esse quadro na tela: ele apareceria num piscar antes de a animação começar
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return ms;
}

function play(m) {
  const c = (rgb) => rgb.map((v) => Math.pow(v / 255, 1.12));     // um pouco mais fundas: a luz somada clareia
  S = {
    w: m.w, h: m.h, cx: m.cx, cy: m.cy, r: m.r,
    p: c(m.p), s: c(m.s),
    arms: m.intro.arms, fx: m.intro.fx, spin: m.intro.spin
  };
  const kind = EYES[m.eye] ? m.eye : 'flat';
  if (kind !== eyeKind) {                                          // o tema mudou depois de a página abrir
    eyeKind = kind;
    progM = finishProgram(program(fragMain(EYES[kind])));
  }
  if (m.art) { texture(2, m.art, { mips: true }); m.art.close(); }
  texture(3, m.word, { mips: true });
  m.word.close();

  size(1);
  const ms = benchmark();
  // 4,5 ms cabem em 144 Hz com folga; o mergulho dura meio segundo e pode custar mais
  const fit = Math.min(Math.sqrt(4.5 / ms.calm), ms.dive ? Math.sqrt(9 / ms.dive) : 1);
  if (fit < 1) size(Math.max(fit, 0.5));
  if (m.freeze != null) return freeze(m.freeze);                   // só para conferir um instante parado

  ang = 0;
  const dts = [];
  let worst = [0, 0];                                              // o quadro mais demorado e em que instante
  let last = 0;
  let closed = false;
  let portal = false;
  const frame = (now) => {
    if (!last) {
      last = now;
      postMessage({ type: 'start' });
    }
    // relógio dos quadros do monitor; se um quadro atrasar, o tempo estica em vez de pular
    const raw = (now - last) / 1000;
    last = now;
    if (raw > 0) { dts.push(raw * 1000); if (raw > worst[0]) worst = [raw, time]; }
    const dt = Math.min(raw, 1 / 30);
    if (skipped && time < T.dive) time = T.dive;
    else time += dt;
    const a = angleAt(time);
    // borrão: o quanto o olho gira durante um "obturador" de 1/90 s
    blur = clamp(dt > 0 ? ((a - ang) / dt) / 90 : 0, -1.2, 1.2);
    ang = a;
    draw(Math.min(time, T.end));
    if (!closed && time >= T.close) { closed = true; postMessage({ type: 'closed' }); }
    if (!portal && time >= T.portal) { portal = true; postMessage({ type: 'portal' }); }
    if (time >= T.end) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const sorted = dts.slice().sort((x, y) => x - y);
      const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0;
      postMessage({ type: 'done', stats: { frames: dts.length, median: at(0.5), p95: at(0.95), max: at(1), maxAt: worst[1], gpu: ms.calm, gpuDive: ms.dive, scale: S.scale, eye: eyeKind } });
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function freeze(t) {
  time = t;
  ang = angleAt(t);
  blur = clamp((ang - angleAt(t - 1 / 90)), -1.2, 1.2);
  requestAnimationFrame(() => {
    draw(t);
    requestAnimationFrame(() => postMessage({ type: 'frozen' }));
  });
}

onmessage = ({ data }) => {
  try {
    if (data.type === 'init') init(data.canvas, data.eye);
    else if (data.type === 'play') play(data);
    else if (data.type === 'freeze') freeze(data.t);
    else if (data.type === 'skip') skipped = true;
  } catch (err) {
    postMessage({ type: 'fail', message: err && err.message });
  }
};
