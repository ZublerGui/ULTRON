// Temas do ULTRON. Cada tema é UM objeto nesta lista (veja "Temas" no README).
//
//   id      identificador salvo nas preferências (minúsculas, números e hífen)
//   name    nome mostrado no seletor
//   emblem  SVG da imagem ao lado do nome, do ícone do botão Tema e da pastilha do
//           tema no seletor (viewBox 0 0 32 32).
//           O que tiver a classe "emblem-spin" gira com a mesma animação em todos
//           os temas (no botão Tema e no seletor fica parado). Use só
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
    // Emblema = imagem escolhida pelo dono, vetorizada (traçado da própria imagem):
    // disco vermelho, um caminho preto só com as três lâminas, o anel fino e o anel
    // da pupila (gira em volta do centro) e a pupila vermelha por cima, parada.
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="sharingan">
        <circle cx="16" cy="16" r="15.5" fill="#fd0102"/>
        <g class="emblem-spin">
          <path fill="#000" fill-rule="evenodd" d="M25.25 3.76C25.19 3.82 25.12 3.92 25.08 3.97C25 4.1 24.84 4.19 24.02 4.61C23.62 4.81 23.06 5.1 22.75 5.26C21.87 5.72 21.69 5.75 21.13 5.54C20.44 5.29 19.06 4.86 18.65 4.77C18.46 4.73 18.17 4.66 18 4.62C17.26 4.42 16.71 4.35 15.47 4.28C13.02 4.16 9.19 5.11 7.18 6.36C7.08 6.42 6.8 6.59 6.57 6.73C6.13 7 5.71 7.3 5.27 7.67C5.12 7.79 4.91 7.96 4.79 8.05C4.21 8.49 2.95 9.76 2.23 10.63C1.84 11.11 1.59 11.33 1.63 11.17C1.65 11.1 1.48 11.01 1.35 11.01C1.31 11.01 1.05 11.87 .9 12.5C.82 12.83 .66 13.68 .68 13.69C.69 13.71 .98 13.76 1.11 13.77C1.3 13.79 1.49 13.89 1.96 14.21C2.2 14.37 2.48 14.56 2.6 14.63C2.71 14.69 2.94 14.84 3.1 14.95C3.27 15.06 3.54 15.24 3.72 15.34C4.33 15.71 4.48 15.93 4.6 16.63C4.64 16.86 4.69 17.12 4.72 17.21C4.74 17.29 4.78 17.51 4.81 17.7C4.88 18.11 5.07 18.91 5.19 19.32C5.24 19.49 5.32 19.75 5.36 19.9C5.51 20.49 6.04 21.79 6.3 22.22C6.39 22.37 6.6 22.74 6.78 23.04C7.19 23.75 7.39 24.02 8.26 25.07C8.83 25.76 10.28 27.12 10.93 27.58C11.09 27.69 11.3 27.85 11.4 27.92C12.72 28.93 15.38 30.03 17.71 30.52C18.65 30.72 19.18 30.89 18.88 30.89C18.83 30.89 18.82 31.04 18.88 31.18C18.92 31.28 20.37 30.91 21.35 30.54C21.81 30.38 21.77 30.41 21.71 30.26C21.68 30.19 21.66 30.11 21.65 30.08C21.64 30.06 21.62 29.96 21.59 29.88C21.55 29.72 21.56 29.11 21.63 28.11C21.65 27.92 21.67 27.46 21.68 27.09C21.71 25.92 21.74 25.85 22.62 25.11C22.8 24.96 22.99 24.78 23.04 24.72C23.09 24.65 23.27 24.49 23.44 24.35C24.13 23.81 25.36 22.42 25.9 21.58C27.05 19.79 27.55 18.56 28.21 15.91C28.64 14.17 28.63 12.01 28.19 9.62C28.07 8.92 28.03 8.79 27.9 8.37C27.84 8.2 27.76 7.88 27.7 7.67C27.65 7.45 27.54 7.11 27.46 6.92C27.21 6.28 27.09 5.73 27.2 5.78C27.23 5.79 27.29 5.75 27.36 5.68L27.48 5.57 26.89 4.99C26.37 4.48 25.81 3.98 25.46 3.72L25.34 3.64 25.25 3.76M15.42 5.32C15.2 5.35 14.1 5.58 13.74 5.68C12.92 5.9 11.48 6.67 10.79 7.26C10.04 7.91 9.44 8.5 9.16 8.89C9.06 9.03 8.9 9.25 8.8 9.38C8.28 10.08 8.15 10.38 8.29 10.61C8.41 10.81 8.58 10.84 10.21 10.87C10.95 10.88 12.04 10.92 12.62 10.94C14.09 11.01 14.37 11.01 14.58 10.93C14.74 10.87 15.42 10.37 16.21 9.75C17.01 9.12 17.83 8.51 18.23 8.23C18.47 8.07 18.8 7.83 18.96 7.7C19.13 7.57 19.41 7.36 19.59 7.23C20.25 6.75 20.43 6.56 20.43 6.37C20.43 6 19.67 5.66 18.31 5.43L17.64 5.31 16.64 5.3C16.1 5.3 15.55 5.31 15.42 5.32M24.22 11.68C24.1 11.7 23.88 11.97 23.6 12.42C23.17 13.12 22.72 13.87 22.55 14.18C22.46 14.34 22.22 14.72 22.03 15.02C21.11 16.42 21.01 16.7 21.07 17.56C21.15 18.6 21.17 18.81 21.26 19.73C21.31 20.26 21.4 21.22 21.45 21.86C21.65 24.17 21.71 24.44 22.05 24.44C22.45 24.44 23.32 23.63 24.28 22.34C26.33 19.59 26.61 15.86 25 12.51C24.69 11.86 24.47 11.63 24.22 11.68M5.65 16.83C5.28 17.03 5.56 18.48 6.29 20.11C6.68 20.99 7.64 22.35 8.26 22.91C9.03 23.6 9.76 24.1 10.72 24.59C11.84 25.17 14.03 25.66 14.9 25.53C15.46 25.45 15.42 25.05 14.74 23.89C14.45 23.39 14.22 22.97 14.07 22.67C13.98 22.51 13.78 22.12 13.6 21.8C13.43 21.49 13.21 21.06 13.1 20.86C12.6 19.87 12.51 19.79 11.08 19.16C10.85 19.05 10.58 18.92 10.47 18.86C10.36 18.8 10.12 18.68 9.93 18.6C9.75 18.51 9.47 18.39 9.31 18.31C9.16 18.24 8.89 18.12 8.72 18.05C8.56 17.97 8.13 17.76 7.77 17.58C6.73 17.05 6.54 16.96 6.28 16.87C6 16.78 5.77 16.76 5.65 16.83"/>
        </g>
        <circle cx="16" cy="16" r="3.15" fill="#fd0102"/>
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
    // Roda de oito raios com alças nas pontas (desenho próprio): primeiro o
    // contorno preto de tudo, depois o amarelo por cima, assim as junções ficam limpas.
    // Os traços pretos são grossos de propósito: na barra a roda tem ~26 px e um
    // contorno fino some (fica abaixo de 1 px).
    // A roda é vazada e perto do disco cheio do Sharingan parecia menor: o viewBox
    // recorta 12% em volta do centro (32 / 1,12 = 28,571), então ela aparece 1,12x
    // maior no mesmo espaço. As pontas das alças passam um pouco da caixa (o svg
    // tem overflow: visible em todos os lugares) e o giro continua em volta de 16,16.
    emblem: `
      <svg viewBox="1.714 1.714 28.571 28.571" data-emblem="dharmachakra">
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
