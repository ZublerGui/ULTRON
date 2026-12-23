// Medidas de consumo usadas por perf.spec.js e central.spec.js.

// Animações sem fim que estão rodando: os nomes, e as que a placa de vídeo não consegue fazer
// sozinha (mexem em algo além de transform/opacity, ou num pedaço de dentro de um SVG).
const endlessAnimations = (page) => page.evaluate(() => {
  const CHEAP = new Set(['transform', 'translate', 'rotate', 'scale', 'opacity']);
  const META = new Set(['offset', 'computedOffset', 'easing', 'composite']);
  const names = [], slow = [];
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running' || a.effect.getComputedTiming().iterations !== Infinity) continue;
    const props = new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !META.has(k)));
    const el = a.effect.target;
    names.push(a.animationName);
    // (steps() com poucas trocas por ciclo não gera quadro entre elas)
    if (![...props].every((p) => CHEAP.has(p)) || el instanceof SVGElement) slow.push(`${a.animationName} em ${el.tagName}.${el.getAttribute('class')}: ${[...props]}`);
  }
  return { names, slow };
});

// Quanto a página trabalhou em `ms`: recálculos de estilo e layouts.
async function pageWork(page, ms) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const read = async () => {
    const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    return { styles: m.RecalcStyleCount, layouts: m.LayoutCount };
  };
  const a = await read();
  await new Promise((r) => setTimeout(r, ms));
  const b = await read();
  await cdp.detach();
  return { styles: b.styles - a.styles, layouts: b.layouts - a.layouts };
}

module.exports = { endlessAnimations, pageWork };
