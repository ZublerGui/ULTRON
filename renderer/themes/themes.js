// Temas do ULTRON. Cada tema é UM objeto nesta lista (veja "Temas" no README).
//
//   id      identificador salvo nas preferências (minúsculas, números e hífen)
//   name    nome mostrado no seletor
//   swatch  [60%, 30%, 10%]: as três cores da regra 60-30-10, para a bolinha do seletor
//   emblem  SVG da imagem ao lado do nome e do ícone do botão Tema (viewBox 0 0 32 32).
//           O que tiver a classe "emblem-spin" gira com a mesma animação em todos
//           os temas (no botão Tema fica parado). Use só
//           atributos (fill, stroke...): o CSP das páginas bloqueia style="".
//   bar     variáveis CSS da barra (a lista completa, com o visual neutro de base,
//           fica no :root de renderer/styles.css). A barra é vidro neutro: o tema
//           só traz os acentos (nome, brilho, fio de luz, ícones/bordas/hover/ligado
//           dos botões, foco, CPU/RAM), não pinta o fundo nem o texto.
//   panel   variáveis CSS do Painel e do Cofre (base no :root de renderer/dashboard/dashboard.css)
//
// O primeiro tema da lista é o padrão.
window.ULTRON_THEMES = [
  {
    id: 'sharingan',
    name: 'Sharingan',
    // 60% preto, 30% vermelho, 10% laranja
    swatch: ['#070707', '#e00d1b', '#ff7a1a'],
    // Mangekyō Sharingan do Obito (desenho próprio): pupila preta, íris vermelha
    // aparecendo em volta dela, um anel preto fino e três lâminas curvas em
    // cata-vento que nascem do anel e afinam até a ponta, perto da borda da íris.
    // A lâmina é um caminho só, repetido a cada 120°; o anel e as lâminas giram juntos.
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="sharingan">
        <defs>
          <radialGradient id="sh-iris" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ff3b30"/>
            <stop offset="60%" stop-color="#e00d1b"/>
            <stop offset="100%" stop-color="#7a0009"/>
          </radialGradient>
          <radialGradient id="sh-shine" cx="34%" cy="26%" r="40%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.4"/>
            <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="16" cy="16" r="15.2" class="eye-rim"/>
        <circle cx="16" cy="16" r="14" fill="url(#sh-iris)"/>
        <g class="eye-blades emblem-spin">
          <path d="M21.41 17.45C27.42 13.99 20.3 2.78 9.11 4.98C14.58 5.9 18.85 8.95 18.63 11.06A5.6 5.6 0 0 1 21.41 17.45Z"/>
          <path d="M21.41 17.45C27.42 13.99 20.3 2.78 9.11 4.98C14.58 5.9 18.85 8.95 18.63 11.06A5.6 5.6 0 0 1 21.41 17.45Z" transform="rotate(120 16 16)"/>
          <path d="M21.41 17.45C27.42 13.99 20.3 2.78 9.11 4.98C14.58 5.9 18.85 8.95 18.63 11.06A5.6 5.6 0 0 1 21.41 17.45Z" transform="rotate(240 16 16)"/>
          <circle cx="16" cy="16" r="5.6" fill="none" stroke="#050000" stroke-width="1.5"/>
        </g>
        <circle cx="16" cy="16" r="2.5" class="eye-pupil"/>
        <circle cx="16" cy="16" r="14" fill="url(#sh-shine)"/>
      </svg>`,
    bar: {
      '--primary': '#ff2a36',
      '--secondary': '#ff7a1a',
      '--tint': 'rgba(224, 13, 27, 0.20)',
      '--name': 'linear-gradient(90deg, #ff6b61 0%, #ff2a36 55%, #e00d1b 100%)',
      '--glow': 'rgba(255, 30, 45, 0.55)',
      '--glow-strong': 'rgba(255, 30, 45, 0.85)',
      '--line': 'rgba(255, 42, 54, 0.85)',
      '--focus': '#ff7a1a',
      '--ctl-icon': '#ff4d57',
      '--ctl-border': 'rgba(255, 42, 54, 0.50)',
      '--ctl-bg-hover': 'linear-gradient(180deg, rgba(255, 42, 54, 0.24), rgba(255, 122, 26, 0.08))',
      '--ctl-border-hover': '#ff7a1a',
      '--ctl-on-bg': 'linear-gradient(180deg, rgba(255, 59, 71, 0.90), rgba(196, 0, 15, 0.90))',
      '--ctl-on-border': '#ff7a1a',
      '--ctl-on-text': '#ffffff',
      '--ctl-on-shadow': 'inset 0 1px 0 rgba(255, 190, 190, 0.6), 0 0 10px rgba(255, 42, 54, 0.45)',
      '--field-border': 'rgba(255, 42, 54, 0.35)',
      '--meter-fill': 'linear-gradient(90deg, #a3000d, #ff2a36 80%, #ff7a1a)',
      '--meter-glow': 'rgba(255, 42, 54, 0.55)'
    },
    panel: {
      '--theme-glow': 'rgba(255, 30, 45, 0.55)',
      '--theme-glow-strong': 'rgba(255, 30, 45, 0.85)',
      '--theme-name': 'linear-gradient(90deg, #fff 0%, #ffd2d5 45%, #ff3b47 100%)',
      '--theme-bg-1': 'rgba(255, 40, 60, 0.13)',
      '--theme-bg-2': 'rgba(255, 122, 26, 0.06)',
      '--theme-line': 'rgba(224, 13, 27, 0.8)'
    }
  },

  {
    id: 'dharmachakra',
    name: 'Dharmachakra',
    // 60% branco, 30% amarelo, 10% azul
    swatch: ['#fafaf7', '#ffc800', '#1f63e0'],
    // Roda de oito raios com alças nas pontas (desenho próprio): primeiro o
    // contorno preto de tudo, depois o amarelo por cima, assim as junções ficam limpas.
    // Os traços pretos são grossos de propósito: na barra a roda tem ~26 px e um
    // contorno fino some (fica abaixo de 1 px).
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="dharmachakra">
        <defs>
          <g id="dh-arm-line">
            <path d="M16 12.2V4" stroke="#17130a" stroke-width="3.6" stroke-linecap="round"/>
            <ellipse cx="16" cy="2.65" rx="2.3" ry="2.75" fill="#17130a"/>
          </g>
          <g id="dh-arm">
            <path d="M16 12.2V4" stroke="#ffc800" stroke-width="1.7" stroke-linecap="round"/>
            <ellipse cx="16" cy="2.65" rx="1.25" ry="1.7" fill="#ffd83d"/>
            <path d="M14.85 4.6H17.15" stroke="#17130a" stroke-width="1.05"/>
          </g>
        </defs>
        <g class="emblem-spin">
          <use href="#dh-arm-line"/>
          <use href="#dh-arm-line" transform="rotate(45 16 16)"/>
          <use href="#dh-arm-line" transform="rotate(90 16 16)"/>
          <use href="#dh-arm-line" transform="rotate(135 16 16)"/>
          <use href="#dh-arm-line" transform="rotate(180 16 16)"/>
          <use href="#dh-arm-line" transform="rotate(225 16 16)"/>
          <use href="#dh-arm-line" transform="rotate(270 16 16)"/>
          <use href="#dh-arm-line" transform="rotate(315 16 16)"/>
          <circle cx="16" cy="16" r="9.6" fill="none" stroke="#17130a" stroke-width="4"/>
          <use href="#dh-arm"/>
          <use href="#dh-arm" transform="rotate(45 16 16)"/>
          <use href="#dh-arm" transform="rotate(90 16 16)"/>
          <use href="#dh-arm" transform="rotate(135 16 16)"/>
          <use href="#dh-arm" transform="rotate(180 16 16)"/>
          <use href="#dh-arm" transform="rotate(225 16 16)"/>
          <use href="#dh-arm" transform="rotate(270 16 16)"/>
          <use href="#dh-arm" transform="rotate(315 16 16)"/>
          <circle cx="16" cy="16" r="9.6" fill="none" stroke="#ffc800" stroke-width="1.9"/>
          <circle cx="16" cy="16" r="4" fill="#ffc800" stroke="#17130a" stroke-width="1.4"/>
          <circle cx="16" cy="16" r="1.7" fill="#17130a"/>
        </g>
      </svg>`,
    bar: {
      '--primary': '#ffc800',
      '--secondary': '#1f63e0',
      '--tint': 'rgba(255, 200, 0, 0.16)',
      '--name': 'linear-gradient(90deg, #ffffff 0%, #fff1b8 45%, #ffc800 100%)',
      '--glow': 'rgba(255, 190, 0, 0.55)',
      '--glow-strong': 'rgba(255, 190, 0, 0.95)',
      '--line': '#ffc800',
      '--focus': '#4d8af5',
      '--ctl-icon': '#ffd23d',
      '--ctl-border': 'rgba(255, 200, 0, 0.50)',
      '--ctl-bg-hover': 'linear-gradient(180deg, rgba(255, 200, 0, 0.22), rgba(31, 99, 224, 0.10))',
      '--ctl-border-hover': '#4d8af5',
      '--ctl-on-bg': 'linear-gradient(180deg, rgba(58, 123, 240, 0.92), rgba(31, 99, 224, 0.92))',
      '--ctl-on-border': '#ffc800',
      '--ctl-on-text': '#ffffff',
      '--ctl-on-icon': '#ffd23d',
      '--ctl-on-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.4), 0 0 8px rgba(31, 99, 224, 0.45)',
      '--field-border': 'rgba(255, 200, 0, 0.32)',
      '--meter-fill': 'linear-gradient(90deg, #e0aa00, #ffc800 82%, #4d8af5)',
      '--meter-glow': 'rgba(255, 200, 0, 0.45)'
    },
    panel: {
      '--theme-glow': 'rgba(255, 196, 0, 0.5)',
      '--theme-glow-strong': 'rgba(255, 196, 0, 0.9)',
      '--theme-name': 'linear-gradient(90deg, #fff 0%, #fff1b8 45%, #ffc800 100%)',
      '--theme-bg-1': 'rgba(255, 200, 0, 0.10)',
      '--theme-bg-2': 'rgba(31, 99, 224, 0.10)',
      '--theme-line': 'rgba(255, 200, 0, 0.85)'
    }
  }
];
