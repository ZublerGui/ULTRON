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

  function apply(id) {
    const theme = find(id);
    if (!theme) return;
    for (const name of setVars) root.style.removeProperty(name);
    const vars = theme[surface] || {};
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    setVars = Object.keys(vars);
    root.dataset.theme = theme.id;
    if (current !== theme.id) {
      for (const el of document.querySelectorAll('.eye, .theme-emblem')) el.innerHTML = theme.emblem;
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
