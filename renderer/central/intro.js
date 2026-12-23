'use strict';
// Abertura da Central (lado da página). O desenho roda no intro-worker.js; aqui fica
// o que precisa do DOM: transformar o emblema do tema e o nome em imagens, dizer onde
// está o planeta (o olho abre exatamente no lugar dele) e avisar a Central de cada fase.
//
// Fases, no <html data-intro="...">  (o central.css esconde e revela os quadros por ela):
//   running  a animação cobre a tela; data-lids="closed" quando as pálpebras se
//            encontram e o fundo escuro da Central pode aparecer por trás delas
//   reveal   o portal abriu: os quadros entram e a areia vira planeta
//   done     acabou: o canvas e o worker são descartados
//
// Se o WebGL falhar, demorar demais, ou o Windows estiver com as animações
// desligadas, pula direto para "reveal": a Central nunca fica presa na abertura.
(function () {
  const root = document.documentElement;
  const START_LIMIT = 3000;              // ms esperando o primeiro quadro
  const EMBLEM_PX = 1024;
  const BEVEL = 9;                       // px: largura do bisel no relevo do olho
  const WORD_W = 2048;
  const WORD_H = 512;

  let stage = null;                      // { canvas, worker }
  let on = {};                           // avisos para a Central
  let timer = 0;
  let revealed = false;

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Canvas + worker. O primeiro nasce assim que o script carrega, para os shaders
  // compilarem enquanto a página ainda está montando.
  function makeStage(theme) {
    const canvas = document.createElement('canvas');
    canvas.id = 'intro';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    const worker = new Worker('intro-worker.js');
    worker.onmessage = ({ data }) => onMessage(data);
    worker.onerror = (e) => { e.preventDefault(); fail(e.message); };
    const off = canvas.transferControlToOffscreen();
    worker.postMessage({ type: 'init', canvas: off, eye: eyeOf(theme) }, [off]);
    return { canvas, worker };
  }

  function clearStage() {
    clearTimeout(timer);
    if (!stage) return;
    stage.worker.terminate();
    stage.canvas.remove();
    stage = null;
  }

  // Desenho do tema (SVG) com 30% de folga em volta: o olho cabe com o que passar do disco.
  async function rasterize(markup) {
    const box = document.createElement('div');
    box.innerHTML = markup;
    const svg = box.querySelector('svg');
    svg.setAttribute('viewBox', '-4.8 -4.8 41.6 41.6');
    svg.setAttribute('width', EMBLEM_PX);
    svg.setAttribute('height', EMBLEM_PX);
    const img = new Image();
    img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await img.decode();
    return img;
  }

  const layer = (paint) => {
    const c = new OffscreenCanvas(EMBLEM_PX, EMBLEM_PX);
    paint(c.getContext('2d'));
    return c;
  };

  // O que cada olho usa: 'flat' o emblema como ele é; 'globe' um relevo; 'wheel' nada (é um modelo 3D).
  async function eyeArt(theme) {
    const eye = eyeOf(theme);
    if (eye === 'wheel') return null;
    if (eye === 'flat') {
      const img = await rasterize(theme.emblem);
      return layer((x) => x.drawImage(img, 0, 0, EMBLEM_PX, EMBLEM_PX)).transferToImageBitmap();
    }
    // Relevo, um canal para cada versão: vermelho = o desenho nítido, verde = borrado (a
    // altura, com as bordas em bisel), azul = a primeira forma, também borrada.
    const { relief, first } = theme.intro;
    const [mark, from] = await Promise.all([rasterize(relief), rasterize(first || relief)]);
    return layer((x) => {
      x.fillStyle = '#000';
      x.fillRect(0, 0, EMBLEM_PX, EMBLEM_PX);
      x.globalCompositeOperation = 'lighter';
      for (const [img, color, blur] of [[mark, '#f00', 0], [mark, '#0f0', BEVEL], [from, '#00f', BEVEL]]) {
        x.drawImage(layer((y) => {
          if (blur) y.filter = `blur(${blur}px)`;
          y.drawImage(img, 0, 0, EMBLEM_PX, EMBLEM_PX);
          y.filter = 'none';
          y.globalCompositeOperation = 'source-in';
          y.fillStyle = color;
          y.fillRect(0, 0, EMBLEM_PX, EMBLEM_PX);
        }), 0, 0);
      }
    }).transferToImageBitmap();
  }

  // "ULTRON" e, embaixo, o nome do tema: só a máscara, a cor é do shader.
  function wordImage(theme) {
    const c = new OffscreenCanvas(WORD_W, WORD_H);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    // o letterSpacing sobra depois da última letra: meio espaço para a direita recentra
    const line = (text, font, gap, y) => {
      x.font = font;
      x.letterSpacing = `${gap}px`;
      x.fillText(text, WORD_W / 2 + gap / 2, y);
    };
    line('ULTRON', "700 270px Bahnschrift, 'Segoe UI', sans-serif", 96, 280);
    line(theme.name.toUpperCase(), "600 66px Bahnschrift, 'Segoe UI', sans-serif", 46, 430);
    return c.transferToImageBitmap();
  }

  function onMessage(m) {
    if (m.type === 'start') { clearTimeout(timer); root.dataset.lids = 'closing'; }
    else if (m.type === 'closed') root.dataset.lids = 'closed';
    else if (m.type === 'portal') reveal();
    else if (m.type === 'done') { api.stats = m.stats; clearStage(); settle(); }
    else if (m.type === 'frozen') { clearTimeout(timer); if (on.frozen) on.frozen(); }
    else if (m.type === 'fail') fail(m.message);
  }

  function reveal() {
    if (root.dataset.intro === 'running') {
      root.dataset.lids = 'closed';
      root.dataset.intro = 'reveal';
    }
    // (o worker pode falhar antes de a Central chamar play: o aviso sai quando ela chegar)
    if (!revealed && on.reveal) { revealed = true; on.reveal(); }
  }

  // "done" só depois que o último quadro terminou de entrar (senão ele pularia)
  async function settle() {
    const entering = document.getAnimations().filter((a) => String(a.animationName).startsWith('in-'));
    await Promise.allSettled(entering.map((a) => a.finished));
    if (root.dataset.intro !== 'reveal') return;
    root.dataset.intro = 'done';
    if (on.done) on.done();
  }

  function fail(message) {
    api.error = message || 'a abertura não começou a tempo';
    clearStage();
    reveal();
    settle();
  }

  const api = {
    stats: null,                         // quadros da última abertura (os testes conferem a fluidez)
    error: null,
    get running() { return root.dataset.intro === 'running'; },

    // scene(): { cx, cy, r, p, s } em px da página, lido na hora de começar
    async play({ theme, scene, ready, reveal: onReveal, done, frozen, freeze }) {
      on = { reveal: onReveal, done, frozen };
      if (freeze == null && (calm || api.error)) { reveal(); return settle(); }
      try {
        // rede de segurança: se a janela nunca avisar que apareceu, a Central abre sem animação
        timer = setTimeout(() => fail(), START_LIMIT * 2);
        if (!stage) stage = makeStage(theme);
        root.style.setProperty('--eye-y', `${scene().cy}px`);
        const [art] = await Promise.all([eyeArt(theme), ready]);
        const word = wordImage(theme);
        if (!stage) return;
        clearTimeout(timer);
        timer = setTimeout(() => fail(), START_LIMIT);
        const k = Math.min(2, window.devicePixelRatio || 1);
        const { cx, cy, r, p, s } = scene();
        stage.worker.postMessage({
          type: 'play', freeze, eye: eyeOf(theme), art, word, p, s,
          w: innerWidth * k, h: innerHeight * k, cx: cx * k, cy: cy * k, r: r * k,
          intro: { arms: 3, spin: 'whip', ...theme.intro, fx: fxOf(theme) }
        }, [art, word].filter(Boolean));
      } catch (err) { fail(err && err.message); }
    },
    freeze(t) { if (stage) stage.worker.postMessage({ type: 'freeze', t }); },
    skip() { if (stage) stage.worker.postMessage({ type: 'skip' }); }
  };

  // tema sem a chave "intro" (ou incompleta): um meio-termo que serve para qualquer desenho
  function fxOf(theme) {
    const f = { flame: 0.5, rays: 0.2, ripple: 0.2, spiral: 0.4, ...(theme.intro && theme.intro.fx) };
    return [f.flame, f.rays, f.ripple, f.spiral];
  }

  // qual olho o tema usa (sem as peças do relevo, volta para o emblema chapado)
  function eyeOf(theme) {
    const i = (theme && theme.intro) || {};
    return i.eye === 'wheel' || (i.eye === 'globe' && i.relief) ? i.eye : 'flat';
  }

  root.dataset.intro = 'running';
  if (!calm) {
    const { list, current } = window.ULTRON_THEME;
    try { stage = makeStage(list.find((t) => t.id === current)); } catch { stage = null; }
  }
  window.ULTRON_INTRO = api;
})();
