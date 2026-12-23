// Aplica o tema (definido em themes.js) na página: variáveis CSS, data-theme no
// <html> e a imagem de cada ".eye" (e do botão Tema, ".theme-emblem"). Serve para a barra, o Painel e o Cofre: o
// atributo data-surface do <html> diz qual conjunto de variáveis usar ("bar" ou "panel").
// O tema escolhido fica salvo pelo processo principal (prefs.json) e chega pelo
// preload em window.ultronTheme; quando muda, todas as janelas abertas recebem.
(function () {
  const themes = window.ULTRON_THEMES || [];
  const bridge = window.ultronTheme || null;
  const root = document.documentElement;
  const surface = root.dataset.surface || 'bar';
  let setVars = [];
  let current = null;

  const find = (id) => themes.find((t) => t.id === id) || themes[0];

  // O emblema da imagem que gira (".eye") vai em camadas: o que vem antes do grupo
  // "emblem-spin", ele, e o que vem depois. O porquê está em emblem.css.
  function draw(el, theme) {
    el.innerHTML = theme.emblem;
    if (!el.classList.contains('eye')) return;
    const base = el.querySelector('svg');
    const spin = [...base.querySelectorAll('.emblem-spin')];
    if (spin.length === 1 && spin[0].parentNode === base) {
      const layer = () => {
        const svg = base.cloneNode(false);
        svg.removeAttribute('data-emblem');
        return svg;
      };
      const top = layer(), art = layer();
      while (spin[0].nextSibling) top.append(spin[0].nextSibling);
      art.append(spin[0]);
      // quem gira é uma caixa HTML: a animação de um <svg> não vai para a placa de vídeo
      const turn = document.createElement('i');
      turn.className = 'eye-turn';
      turn.append(art);
      base.after(turn, top);
    }
    for (const name of ['eye-halo strong', 'eye-halo']) {
      const halo = document.createElement('i');
      halo.className = name;
      el.prepend(halo);
    }
  }

  function apply(id) {
    const theme = find(id);
    if (!theme) return;
    for (const name of setVars) root.style.removeProperty(name);
    const vars = theme[surface] || {};
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    setVars = Object.keys(vars);
    root.dataset.theme = theme.id;
    if (current !== theme.id) {
      for (const el of document.querySelectorAll('.eye, .theme-emblem')) draw(el, theme);
    }
    current = theme.id;
    document.dispatchEvent(new CustomEvent('ultron:theme', { detail: theme }));
  }

  window.ULTRON_THEME = {
    list: themes,
    get current() { return current; },
    // troca e salva (só a barra pode salvar; nas outras janelas só aplica)
    set(id) {
      apply(id);
      if (bridge && bridge.set) bridge.set(current);
    }
  };

  apply(bridge ? bridge.initial : '');
  if (bridge) bridge.onChange(apply);
})();
