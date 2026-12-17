// Temas do ULTRON. Cada tema é UM objeto nesta lista (veja "Temas" no README).
//
//   id      identificador salvo nas preferências (minúsculas, números e hífen)
//   name    nome mostrado no seletor
//   swatch  [60%, 30%, 10%]: as três cores da regra 60-30-10, para a bolinha do seletor
//   emblem  SVG da imagem ao lado do nome (viewBox 0 0 32 32). O que tiver a classe
//           "emblem-spin" gira com a mesma animação em todos os temas. Use só
//           atributos (fill, stroke...): o CSP das páginas bloqueia style="".
//   bar     variáveis CSS da barra (a lista completa, com o visual neutro de base,
//           fica no :root de renderer/styles.css)
//   panel   variáveis CSS do Painel e do Cofre (base no :root de renderer/dashboard/dashboard.css)
//
// O primeiro tema da lista é o padrão.
window.ULTRON_THEMES = [
  {
    id: 'sharingan',
    name: 'Sharingan',
    // 60% preto, 30% vermelho, 10% laranja
    swatch: ['#070707', '#e00d1b', '#ff7a1a'],
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="sharingan">
        <defs>
          <radialGradient id="iris" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ff4a3d"/>
            <stop offset="55%" stop-color="#e00d1b"/>
            <stop offset="100%" stop-color="#6e0008"/>
          </radialGradient>
          <radialGradient id="shine" cx="34%" cy="26%" r="40%">
            <stop offset="0%" stop-color="#fff" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="16" cy="16" r="15.2" class="eye-rim"/>
        <circle cx="16" cy="16" r="14" fill="url(#iris)"/>
        <circle cx="16" cy="16" r="8.6" class="eye-ring"/>
        <g class="eye-blades emblem-spin">
          <path d="M16 12.3C19.6 9.4 24.6 10.2 26.6 14.6C24 12.6 20.4 12.2 16.6 14Z"/>
          <path d="M16 12.3C19.6 9.4 24.6 10.2 26.6 14.6C24 12.6 20.4 12.2 16.6 14Z" transform="rotate(90 16 16)"/>
          <path d="M16 12.3C19.6 9.4 24.6 10.2 26.6 14.6C24 12.6 20.4 12.2 16.6 14Z" transform="rotate(180 16 16)"/>
          <path d="M16 12.3C19.6 9.4 24.6 10.2 26.6 14.6C24 12.6 20.4 12.2 16.6 14Z" transform="rotate(270 16 16)"/>
        </g>
        <circle cx="16" cy="16" r="3.7" class="eye-pupil"/>
        <circle cx="16" cy="16" r="14" fill="url(#shine)"/>
      </svg>`,
    bar: {
      '--primary': '#ff2a36',
      '--secondary': '#ff7a1a',
      '--text': '#f8f3f3',
      '--muted': 'rgba(244, 230, 230, 0.82)',
      '--smoke-top': 'rgba(12, 6, 7, 0.80)',
      '--smoke-bottom': 'rgba(2, 1, 1, 0.90)',
      '--scrim': 'radial-gradient(closest-side, rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0.35) 60%, transparent)',
      '--name': 'linear-gradient(90deg, #ff6b61 0%, #ff2a36 55%, #e00d1b 100%)',
      '--glow': 'rgba(255, 30, 45, 0.55)',
      '--glow-strong': 'rgba(255, 30, 45, 0.85)',
      '--line': 'rgba(224, 13, 27, 0.85)',
      '--focus': '#ff7a1a',
      '--ctl-bg': 'linear-gradient(180deg, rgba(224, 13, 27, 0.26), rgba(110, 0, 8, 0.14))',
      '--ctl-bg-hover': 'linear-gradient(180deg, rgba(255, 122, 26, 0.22), rgba(224, 13, 27, 0.16))',
      '--ctl-border': 'rgba(255, 42, 54, 0.55)',
      '--ctl-border-hover': '#ff7a1a',
      '--ctl-shadow': 'inset 0 1px 0 rgba(255, 140, 140, 0.22), 0 1px 2px rgba(0, 0, 0, 0.5)',
      '--ctl-on-bg': 'linear-gradient(180deg, #ff3b47, #c4000f)',
      '--ctl-on-border': '#ff7a1a',
      '--ctl-on-text': '#ffffff',
      '--ctl-on-shadow': 'inset 0 1px 0 rgba(255, 190, 190, 0.6), 0 0 10px rgba(255, 42, 54, 0.45)',
      '--field-bg': 'linear-gradient(180deg, rgba(0, 0, 0, 0.6), rgba(24, 0, 3, 0.42))',
      '--field-bg-focus': 'linear-gradient(180deg, rgba(0, 0, 0, 0.66), rgba(30, 0, 4, 0.5))',
      '--field-border': 'rgba(255, 42, 54, 0.38)',
      '--meter-track': 'rgba(40, 0, 4, 0.6)',
      '--meter-fill': 'linear-gradient(90deg, #a3000d, #ff2a36 80%, #ff7a1a)',
      '--meter-glow': 'rgba(255, 42, 54, 0.55)',
      '--menu-bg': 'linear-gradient(180deg, rgba(26, 6, 8, 0.97), rgba(8, 2, 3, 0.97))'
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
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="dharmachakra">
        <defs>
          <g id="dh-arm-line">
            <path d="M16 12.2V4" stroke="#17130a" stroke-width="3.1" stroke-linecap="round"/>
            <ellipse cx="16" cy="2.65" rx="2.05" ry="2.5" fill="#17130a"/>
          </g>
          <g id="dh-arm">
            <path d="M16 12.2V4" stroke="#ffc800" stroke-width="1.7" stroke-linecap="round"/>
            <ellipse cx="16" cy="2.65" rx="1.25" ry="1.7" fill="#ffd83d"/>
            <path d="M14.85 4.6H17.15" stroke="#17130a" stroke-width="0.8"/>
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
          <circle cx="16" cy="16" r="9.6" fill="none" stroke="#17130a" stroke-width="3.4"/>
          <use href="#dh-arm"/>
          <use href="#dh-arm" transform="rotate(45 16 16)"/>
          <use href="#dh-arm" transform="rotate(90 16 16)"/>
          <use href="#dh-arm" transform="rotate(135 16 16)"/>
          <use href="#dh-arm" transform="rotate(180 16 16)"/>
          <use href="#dh-arm" transform="rotate(225 16 16)"/>
          <use href="#dh-arm" transform="rotate(270 16 16)"/>
          <use href="#dh-arm" transform="rotate(315 16 16)"/>
          <circle cx="16" cy="16" r="9.6" fill="none" stroke="#ffc800" stroke-width="1.9"/>
          <circle cx="16" cy="16" r="4" fill="#ffc800" stroke="#17130a" stroke-width="1.1"/>
          <circle cx="16" cy="16" r="1.5" fill="#17130a"/>
        </g>
      </svg>`,
    bar: {
      '--primary': '#ffc800',
      '--secondary': '#1f63e0',
      '--text': '#121418',
      '--muted': '#454a54',
      '--smoke-top': 'rgba(255, 255, 255, 0.92)',
      '--smoke-bottom': 'rgba(241, 241, 236, 0.95)',
      '--legible': '0 0 1px rgba(255, 255, 255, 0.9), 0 0 6px rgba(255, 255, 255, 0.7)',
      '--scrim': 'radial-gradient(closest-side, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0.25) 60%, transparent)',
      '--name': 'linear-gradient(90deg, #121418 0%, #3a2f00 45%, #8a6500 100%)',
      '--name-shadow': 'drop-shadow(0 1px 0 rgba(255, 200, 0, 0.95))',
      '--glow': 'rgba(255, 190, 0, 0.55)',
      '--glow-strong': 'rgba(255, 190, 0, 0.95)',
      '--line': '#ffc800',
      '--focus': '#1f63e0',
      '--ctl-bg': 'linear-gradient(180deg, #ffe066, #ffc800)',
      '--ctl-bg-hover': 'linear-gradient(180deg, #ffeb99, #ffd02a)',
      '--ctl-border': '#c79a00',
      '--ctl-border-hover': '#1f63e0',
      '--ctl-text': '#121418',
      '--ctl-text-shadow': 'none',
      '--ctl-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.75), 0 1px 2px rgba(0, 0, 0, 0.18)',
      '--ctl-on-bg': 'linear-gradient(180deg, #3a7bf0, #1f63e0)',
      '--ctl-on-border': '#174fb8',
      '--ctl-on-text': '#ffffff',
      '--ctl-on-shadow': 'inset 0 1px 0 rgba(255, 255, 255, 0.4), 0 0 8px rgba(31, 99, 224, 0.35)',
      '--field-bg': 'linear-gradient(180deg, #f1f1ec, #ffffff)',
      '--field-bg-focus': '#ffffff',
      '--field-border': 'rgba(18, 20, 24, 0.2)',
      '--field-text-shadow': 'none',
      '--field-shadow': 'inset 0 1px 2px rgba(0, 0, 0, 0.12), 0 1px 0 rgba(255, 255, 255, 0.9)',
      '--kbd-bg': 'linear-gradient(180deg, #ffffff, #ecece6)',
      '--kbd-border': 'rgba(18, 20, 24, 0.2)',
      '--meter-track': 'rgba(18, 20, 24, 0.12)',
      '--meter-fill': 'linear-gradient(90deg, #e0aa00, #ffc800 82%, #1f63e0)',
      '--meter-glow': 'rgba(31, 99, 224, 0.25)',
      '--menu-bg': 'linear-gradient(180deg, #ffffff, #f3f3ee)'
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
