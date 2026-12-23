// Temas do ULTRON. Cada tema é UM objeto nesta lista (veja "Temas" no README).
//
//   id      identificador salvo nas preferências (minúsculas, números e hífen)
//   name    nome mostrado no seletor
//   emblem  SVG da imagem ao lado do nome, do ícone do botão Tema, do
//           seletor de temas e do olho da abertura da Central (viewBox 0 0 32 32).
//           O que tiver a classe "emblem-spin" gira com a mesma animação em todos
//           os temas (no botão Tema e no seletor fica parado). Use só
//           atributos (fill, stroke...): o CSP das páginas bloqueia style="".
//   bar     variáveis CSS da barra e da Central (a lista completa, com o visual neutro
//           de base, fica no :root de renderer/styles.css). A barra é vidro neutro: o
//           tema só traz os acentos (nome, brilho, fio de luz, ícones/bordas/hover/ligado
//           dos botões, foco), não pinta o fundo nem o texto.
//           Regra das cores: a cor principal, preto e tons vizinhos dela (nada de cor
//           contrastante, como o azul que o Dharmachakra tinha).
//   panel   variáveis CSS do Painel e do Cofre (base no :root de renderer/dashboard/dashboard.css):
//             --theme-*  cabeçalho e brilho do fundo
//             --tone-1..8  tons das áreas: 1 é a cor principal, 2 o mais claro, 3 o mais fundo
//             --heat-1..5  mapa de calor, do escuro ao claro
//             --cold, --warm, --hot  temperatura (a umidade usa o frio)
//           Todos da família do tema; o que os separa é principalmente a claridade.
//   intro   (opcional) o jeito do tema na abertura da Central (renderer/central/intro.js):
//             arms  quantos braços tem o desenho do olho (3 lâminas, 8 raios...)
//             fx    força de cada efeito: { flame, rays, ripple, spiral } (0 a 1)
//             spin  'whip' gira num golpe só; 'evolve' começa devagar e dispara;
//                   'step' gira aos trancos, um braço por vez
//             eye   como o olho é desenhado: 'flat' (padrão) usa o emblema como uma lente;
//                   'globe' é um globo ocular 3D, com o desenho em relevo; 'wheel' é o
//                   leme modelado em 3D (só ele: a forma está no intro-worker.js)
//             relief, first   (só 'globe') SVGs em branco: o desenho que vira relevo e a
//                   forma de onde ele nasce
//   Os ids dentro dos SVGs levam o prefixo do tema: o emblema aparece várias vezes na página.
//
// O primeiro tema da lista é o padrão.

// O desenho preto do Sharingan e, para a abertura, os três tomoe da forma anterior.
const SHARINGAN = 'M19.39 25.73C21.33 25.05 23.13 23.93 24.55 22.35C25.97 20.76 26.99 18.73 27.39 16.47C27.78 14.22 27.54 11.75 26.56 9.45C25.59 7.14 23.87 5.01 21.57 3.48C22.14 5.25 22.51 6.82 22.73 8.2C21.17 6.86 19.3 5.86 17.22 5.42C15.14 4.99 12.87 5.12 10.72 5.9C8.57 6.68 6.55 8.13 5.04 10.13C3.54 12.12 2.55 14.67 2.38 17.43C3.62 16.06 4.8 14.96 5.88 14.07C5.5 16.09 5.57 18.21 6.23 20.23C6.89 22.25 8.14 24.16 9.89 25.62C11.65 27.09 13.91 28.12 16.39 28.42C18.88 28.73 21.58 28.31 24.05 27.08C22.24 26.69 20.7 26.22 19.39 25.73ZM25.69 13.4C25.92 15.3 25.61 17.16 24.91 18.78C24.2 20.4 23.09 21.78 21.76 22.8C20.43 23.82 18.87 24.54 17.22 24.77C12.54 22.36 12.42 19.73 14.2 20.45C14.31 20.49 14.41 20.53 14.52 20.57C19.84 22.3 26.19 17.57 25.69 13.4ZM8.9 8.9C10.43 7.76 12.2 7.09 13.96 6.89C15.71 6.7 17.45 6.97 19.01 7.61C20.56 8.26 21.96 9.25 22.98 10.56C23.24 15.82 21.02 17.23 20.75 15.33C20.74 15.22 20.72 15.11 20.7 15C19.53 9.52 12.27 6.39 8.9 8.9ZM13.4 25.69C11.65 24.94 10.18 23.74 9.14 22.32C8.09 20.9 7.45 19.26 7.23 17.59C7.02 15.93 7.17 14.22 7.8 12.67C12.23 9.82 14.56 11.04 13.04 12.22C12.96 12.29 12.87 12.36 12.79 12.43C8.63 16.18 9.54 24.03 13.4 25.69Z';
const TOMOE = 'M17.21 4.53A2.7 2.7 0 1 1 13.22 6.73C12.09 5.12 9.43 5.04 5.97 8.52C7.6 4.47 13.14 2.58 17.21 4.53ZM25.33 22.78A2.7 2.7 0 1 1 25.41 18.23C27.38 18.05 28.78 15.79 27.49 11.05C30.18 14.49 29.06 20.23 25.33 22.78ZM5.46 20.69A2.7 2.7 0 1 1 9.36 23.04C8.53 24.83 9.79 27.17 14.54 28.42C10.22 29.04 5.81 25.19 5.46 20.69Z';

// O shuriken do Mangekyō verde.
const MANGEKYO = 'M6.38 6.38C10.46 5.81 11.66 10.03 11.9 12.82C11.97 13.59 11.21 14.17 10.48 13.89C7.03 12.56 .42 18.61 6.38 25.62C5.81 21.54 10.03 20.34 12.82 20.1C13.59 20.03 14.17 20.79 13.89 21.52C12.56 24.97 18.61 31.58 25.62 25.62C21.54 26.19 20.34 21.97 20.1 19.18C20.03 18.41 20.79 17.83 21.52 18.11C24.97 19.44 31.58 13.39 25.62 6.38C26.19 10.46 21.97 11.66 19.18 11.9C18.41 11.97 17.83 11.21 18.11 10.48C19.44 7.03 13.39 .42 6.38 6.38Z';

// Os seis tomoe do Rinnegan.
const RINNEGAN = 'M17.48 5.39A2.4 2.4 0 1 1 13.65 6.78C13.1 5.07 10.28 5.69 7.86 8.67C8.86 4.96 15.02 3.47 17.48 5.39ZM25.93 11.97A2.4 2.4 0 1 1 22.81 9.36C24.01 8.02 22.07 5.89 18.28 5.29C21.99 4.3 26.36 8.88 25.93 11.97ZM24.45 22.59A2.4 2.4 0 1 1 25.16 18.58C26.92 18.95 27.79 16.2 26.41 12.62C29.13 15.33 27.34 21.42 24.45 22.59ZM14.52 26.61A2.4 2.4 0 1 1 18.35 25.22C18.9 26.93 21.72 26.31 24.14 23.33C23.14 27.04 16.98 28.53 14.52 26.61ZM6.07 20.03A2.4 2.4 0 1 1 9.19 22.64C7.99 23.98 9.93 26.11 13.72 26.71C10.01 27.7 5.64 23.12 6.07 20.03ZM7.55 9.41A2.4 2.4 0 1 1 6.84 13.42C5.08 13.05 4.21 15.8 5.59 19.38C2.87 16.67 4.66 10.58 7.55 9.41Z';

window.ULTRON_THEMES = [
  {
    id: 'sharingan',
    name: 'Sharingan',
    // 60% preto, 30% vermelho, 10% laranja
    // Desenho próprio, na linha da imagem escolhida pelo dono (Mangekyō de três lâminas):
    // três foices pretas que nascem do anel da pupila e se encadeiam em volta dele, com
    // simetria exata de 120 graus. Elas param a 13,7 do centro: a borda vermelha (até 15,5)
    // fica inteira. Gira só o desenho; a luz do globo (brilho, sombra, aro) fica parada.
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="sharingan">
        <defs>
          <radialGradient id="sh-iris" cx=".36" cy=".32" r=".78"><stop offset="0" stop-color="#ff5344"/><stop offset=".3" stop-color="#ff232c"/><stop offset=".74" stop-color="#fa0411"/><stop offset="1" stop-color="#c20010"/></radialGradient>
          <radialGradient id="sh-edge" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="13.7"><stop offset=".34" stop-color="#1a0306"/><stop offset=".68" stop-color="#4c0a12"/><stop offset="1" stop-color="#1a0306"/></radialGradient>
          <radialGradient id="sh-shade" cx=".41" cy=".38" r=".66"><stop offset=".6" stop-color="#300004" stop-opacity="0"/><stop offset="1" stop-color="#300004" stop-opacity=".28"/></radialGradient>
          <linearGradient id="sh-rim" x1=".15" y1=".12" x2=".85" y2=".88"><stop offset="0" stop-color="#ffb09c"/><stop offset=".34" stop-color="#ff4a44" stop-opacity="0"/><stop offset=".68" stop-color="#ff3a34" stop-opacity="0"/><stop offset="1" stop-color="#ff5a4a" stop-opacity=".7"/></linearGradient>
          <linearGradient id="sh-gloss" x1=".1" y1=".1" x2=".75" y2=".75"><stop offset="0" stop-color="#fff0ea" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a78" stop-opacity="0"/></linearGradient>
        </defs>
        <circle cx="16" cy="16" r="15.5" fill="url(#sh-iris)"/>
        <circle cx="16" cy="16" r="9.87" fill="none" stroke="#7d0009" stroke-opacity=".25" stroke-width="10" stroke-dasharray=".11 .3 .16 .42 .08 .25"/>
        <circle cx="16" cy="16" r="14.95" fill="none" stroke="#5a0007" stroke-opacity=".4" stroke-width=".4"/>
        <g class="emblem-spin">
          <path fill="#080002" stroke="#6d0008" stroke-opacity=".38" stroke-width=".56" stroke-linejoin="round" paint-order="stroke" fill-rule="evenodd" d="${SHARINGAN}"/>
          <path fill="url(#sh-edge)" d="M20.75 15.33C21.12 17.91 25.06 14.4 21.57 3.48C27.93 14.75 21.45 20.28 20.75 15.33ZM13.04 12.22C15.09 10.62 10.09 8.95 2.38 17.43C8.95 6.29 16.98 9.14 13.04 12.22ZM14.2 20.45C11.79 19.48 12.85 24.65 24.05 27.08C11.12 26.96 9.57 18.58 14.2 20.45Z"/>
          <circle cx="16" cy="16" r="3.95" fill="none" stroke="#a30a16" stroke-width=".24"/>
        </g>
        <circle cx="16" cy="16" r="2.9" fill="url(#sh-iris)"/>
        <circle cx="16" cy="16" r="15.3" fill="url(#sh-shade)"/>
        <circle cx="16" cy="16" r="15.1" fill="none" stroke="url(#sh-rim)" stroke-width=".4"/>
        <path fill="url(#sh-gloss)" d="M15.49 1.51A14.5 14.5 0 0 0 1.51 15.49A18.89 18.89 0 0 1 15.49 1.51Z"/>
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
      '--field-border': 'rgba(255, 42, 54, 0.35)'
    },
    panel: {
      '--theme-glow': 'rgba(255, 30, 45, 0.55)',
      '--theme-glow-strong': 'rgba(255, 30, 45, 0.85)',
      '--theme-name': 'linear-gradient(90deg, #fff 0%, #ffd2d5 45%, #ff3b47 100%)',
      '--theme-bg-1': 'rgba(255, 40, 60, 0.13)',
      '--theme-bg-2': 'rgba(255, 122, 26, 0.06)',
      '--theme-line': 'rgba(224, 13, 27, 0.8)',
      // vermelho, creme-pêssego, carmim fundo, laranja / coral, rosa, rosa claro, damasco
      '--tone-1': '#ff3340', '--tone-2': '#ffdfc6', '--tone-3': '#c61a4b', '--tone-4': '#ff9f42',
      '--tone-5': '#ff7a6a', '--tone-6': '#ea6d90', '--tone-7': '#ffb3c1', '--tone-8': '#ffb85a',
      '--heat-1': '#681a29', '--heat-2': '#ac1e35', '--heat-3': '#f22a36', '--heat-4': '#ff8f5a', '--heat-5': '#ffd4a7',
      '--cold': '#d2486f', '--warm': '#ff9a3a', '--hot': '#ffd596'
    },
    intro: {
      arms: 3, fx: { flame: 1, rays: 0.15, ripple: 0, spiral: 0.75 }, spin: 'evolve', eye: 'globe',
      // o Sharingan de três tomoe gira e se transforma no desenho do emblema
      relief: `<svg viewBox="0 0 32 32"><path fill="#fff" fill-rule="evenodd" d="${SHARINGAN}M16 13.1A2.9 2.9 0 1 0 16 18.9A2.9 2.9 0 1 0 16 13.1Z"/></svg>`,
      first: `<svg viewBox="0 0 32 32"><g fill="#fff"><path d="${TOMOE}"/><circle cx="16" cy="16" r="3.6"/></g><circle cx="16" cy="16" r="9" fill="none" stroke="#fff" stroke-width=".9"/></svg>`
    }
  },

  {
    id: 'dharmachakra',
    name: 'Dharmachakra',
    // preto e dourado, com detalhes em âmbar e ouro claro
    // O leme do Mahoraga (Jujutsu Kaisen), desenho próprio: íris dourada cheia, do tamanho
    // das outras, e a roda preta com oito raios que passam do aro e viram manoplas torneadas.
    // Tudo cabe dentro do disco. Um fio de ouro separa a roda do fundo e outro grava o aro;
    // na barra (~26 px) eles somem e fica só a silhueta. Gira a roda; a luz fica parada.
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="dharmachakra">
        <defs>
          <radialGradient id="dh-iris" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="15.5" fx="13.4" fy="12.8"><stop offset="0" stop-color="#ffe680"/><stop offset=".5" stop-color="#ffd42e"/><stop offset=".82" stop-color="#ffc800"/><stop offset=".95" stop-color="#ffb90a"/><stop offset="1" stop-color="#f09400"/></radialGradient>
          <radialGradient id="dh-shade" gradientUnits="userSpaceOnUse" cx="12" cy="11" r="21.7"><stop offset=".6" stop-color="#b04c00" stop-opacity="0"/><stop offset="1" stop-color="#b04c00" stop-opacity=".52"/></radialGradient>
          <radialGradient id="dh-gloss"><stop offset="0" stop-color="#fffdf0" stop-opacity=".9"/><stop offset=".45" stop-color="#fff6cf" stop-opacity=".45"/><stop offset="1" stop-color="#fff6cf" stop-opacity="0"/></radialGradient>
          <radialGradient id="dh-boss" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="2.1" fx="15.3" fy="15.1"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffd42e"/><stop offset="1" stop-color="#e08a00"/></radialGradient>
          <linearGradient id="dh-glint" x1=".3" y1="0" x2=".6" y2="1"><stop offset=".1" stop-color="#fffef6" stop-opacity=".95"/><stop offset="1" stop-color="#fff3b8" stop-opacity=".25"/></linearGradient>
          <path id="dh-arm" d="M17.27 7.65C16.52 7.1 16.52 6.95 16.52 6.3L16.95 6.3A.28 .28 0 0 0 16.95 5.75L16.78 5.75L16.78 5.6C16.88 4.61 17.82 4.68 17.82 3.4C17.82 2.67 17.22 2.23 16.62 2.18C16.62 1.83 16.34 1.6 16 1.6S15.38 1.83 15.38 2.18C14.78 2.23 14.18 2.67 14.18 3.4C14.18 4.68 15.12 4.61 15.22 5.6L15.22 5.75L15.06 5.75A.28 .28 0 0 0 15.06 6.3L15.48 6.3C15.48 6.95 15.48 7.1 14.73 7.65Z"/>
          <path id="dh-cut" d="M15.18 4.65Q16 4.35 16.82 4.65M15.05 2.58Q16 2.18 16.95 2.58M16 11.95V9.4"/>
          <g id="dh-wheel">
            <use href="#dh-arm"/>
            <use href="#dh-arm" transform="rotate(45 16 16)"/>
            <use href="#dh-arm" transform="rotate(90 16 16)"/>
            <use href="#dh-arm" transform="rotate(135 16 16)"/>
            <use href="#dh-arm" transform="rotate(180 16 16)"/>
            <use href="#dh-arm" transform="rotate(225 16 16)"/>
            <use href="#dh-arm" transform="rotate(270 16 16)"/>
            <use href="#dh-arm" transform="rotate(315 16 16)"/>
            <path fill-rule="evenodd" d="M16 7.3A8.7 8.7 0 1 1 16 24.7A8.7 8.7 0 1 1 16 7.3ZM16.7 12.45L16.7 10.41A.85 .85 0 0 1 17.78 9.59A6.65 6.65 0 0 1 19.27 10.21A.85 .85 0 0 1 19.46 11.55L18.02 12.99A.5 .5 0 0 1 17.44 13.09A3.25 3.25 0 0 0 17.04 12.92A.5 .5 0 0 1 16.7 12.45ZM19.01 13.98L20.45 12.54A.85 .85 0 0 1 21.79 12.73A6.65 6.65 0 0 1 22.41 14.22A.85 .85 0 0 1 21.59 15.3L19.55 15.3A.5 .5 0 0 1 19.08 14.96A3.25 3.25 0 0 0 18.91 14.56A.5 .5 0 0 1 19.01 13.98ZM19.55 16.7L21.59 16.7A.85 .85 0 0 1 22.41 17.78A6.65 6.65 0 0 1 21.79 19.27A.85 .85 0 0 1 20.45 19.46L19.01 18.02A.5 .5 0 0 1 18.91 17.44A3.25 3.25 0 0 0 19.08 17.04A.5 .5 0 0 1 19.55 16.7ZM18.02 19.01L19.46 20.45A.85 .85 0 0 1 19.27 21.79A6.65 6.65 0 0 1 17.78 22.41A.85 .85 0 0 1 16.7 21.59L16.7 19.55A.5 .5 0 0 1 17.04 19.08A3.25 3.25 0 0 0 17.44 18.91A.5 .5 0 0 1 18.02 19.01ZM15.3 19.55L15.3 21.59A.85 .85 0 0 1 14.22 22.41A6.65 6.65 0 0 1 12.73 21.79A.85 .85 0 0 1 12.54 20.45L13.98 19.01A.5 .5 0 0 1 14.56 18.91A3.25 3.25 0 0 0 14.96 19.08A.5 .5 0 0 1 15.3 19.55ZM12.99 18.02L11.55 19.46A.85 .85 0 0 1 10.21 19.27A6.65 6.65 0 0 1 9.59 17.78A.85 .85 0 0 1 10.41 16.7L12.45 16.7A.5 .5 0 0 1 12.92 17.04A3.25 3.25 0 0 0 13.09 17.44A.5 .5 0 0 1 12.99 18.02ZM12.45 15.3L10.41 15.3A.85 .85 0 0 1 9.59 14.22A6.65 6.65 0 0 1 10.21 12.73A.85 .85 0 0 1 11.55 12.54L12.99 13.98A.5 .5 0 0 1 13.09 14.56A3.25 3.25 0 0 0 12.92 14.96A.5 .5 0 0 1 12.45 15.3ZM13.98 12.99L12.54 11.55A.85 .85 0 0 1 12.73 10.21A6.65 6.65 0 0 1 14.22 9.59A.85 .85 0 0 1 15.3 10.41L15.3 12.45A.5 .5 0 0 1 14.96 12.92A3.25 3.25 0 0 0 14.56 13.09A.5 .5 0 0 1 13.98 12.99Z"/>
          </g>
        </defs>
        <circle cx="16" cy="16" r="15.5" fill="url(#dh-iris)"/>
        <g fill="none" stroke="#a85000" opacity=".3">
          <circle cx="16" cy="16" r="11.9" stroke-width="6" stroke-dasharray=".1 .5 .16 .72 .08 .38 .12 .6 .18 .86 .1 .48" pathLength="102.72"/>
          <circle cx="16" cy="16" r="14" stroke-width="1.9" stroke-dasharray=".1 .42 .14 .28 .09 .51 .16 .34" pathLength="102" opacity=".7"/>
          <circle cx="16" cy="16" r="5.2" stroke-width="3.6" stroke-dasharray=".2 1.2 .3 1.8 .2 .9 .3 2.1" pathLength="112"/>
        </g>
        <circle cx="16" cy="16" r="15.3" fill="url(#dh-shade)"/>
        <ellipse cx="10" cy="8.6" rx="6" ry="3.6" transform="rotate(-40 10 8.6)" fill="url(#dh-gloss)"/>
        <circle cx="16" cy="16" r="15.02" fill="none" stroke="#8a4200" stroke-width=".56" opacity=".55"/>
        <g class="emblem-spin" fill="#0b0803">
          <use href="#dh-wheel" stroke="#fff0a0" stroke-width=".26" opacity=".3"/>
          <use href="#dh-wheel"/>
          <g fill="none" stroke="#a86400" stroke-width=".11" stroke-linecap="round">
            <use href="#dh-cut"/>
            <use href="#dh-cut" transform="rotate(45 16 16)"/>
            <use href="#dh-cut" transform="rotate(90 16 16)"/>
            <use href="#dh-cut" transform="rotate(135 16 16)"/>
            <use href="#dh-cut" transform="rotate(180 16 16)"/>
            <use href="#dh-cut" transform="rotate(225 16 16)"/>
            <use href="#dh-cut" transform="rotate(270 16 16)"/>
            <use href="#dh-cut" transform="rotate(315 16 16)"/>
            <circle cx="16" cy="16" r="8.24"/>
            <circle cx="16" cy="16" r="7.11"/>
            <circle cx="16" cy="16" r="2.7"/>
          </g>
        </g>
        <circle cx="16" cy="16" r="2.1" fill="url(#dh-boss)"/>
        <circle cx="16" cy="16" r="1.4" fill="none" stroke="#a85a00" stroke-width=".12" opacity=".7"/>
        <path d="M1.72 12.17A14.78 14.78 0 0 1 12.17 1.72A19.19 19.19 0 0 0 1.72 12.17Z" fill="#fffbe0" opacity=".85"/>
        <path d="M30.28 19.83A14.78 14.78 0 0 1 19.83 30.28A18.61 18.61 0 0 0 30.28 19.83Z" fill="#ffd75e" opacity=".5"/>
        <ellipse cx="11.37" cy="4.82" rx="2.1" ry="1" transform="rotate(-22.5 11.37 4.82)" fill="url(#dh-glint)"/>
      </svg>`,
    bar: {
      '--primary': '#ffc800',
      '--secondary': '#ff9d1a',
      // o símbolo da Central fica todo dourado
      '--core-accent': '#ffe680',
      // halo do planeta da Central: âmbar, porque amarelo quase transparente no preto fica verde
      '--halo': '#ff9d1a',
      '--tint': 'rgba(255, 200, 0, 0.16)',
      '--name': 'linear-gradient(90deg, #ffffff 0%, #fff1b8 45%, #ffc800 100%)',
      '--glow': 'rgba(255, 190, 0, 0.55)',
      '--glow-strong': 'rgba(255, 190, 0, 0.95)',
      '--line': '#ffc800',
      '--focus': '#ffe680',
      '--ctl-icon': '#ffd23d',
      '--ctl-border': 'rgba(255, 200, 0, 0.50)',
      '--ctl-bg-hover': 'linear-gradient(180deg, rgba(255, 200, 0, 0.24), rgba(255, 157, 26, 0.08))',
      '--ctl-border-hover': '#ffe680',
      // ligado: ouro cheio, com o texto preto (branco sobre dourado não se lê)
      '--ctl-on-bg': 'linear-gradient(180deg, rgba(255, 216, 77, 0.95), rgba(226, 158, 0, 0.95))',
      '--ctl-on-border': '#ffe680',
      '--ctl-on-text': '#171003',
      '--ctl-on-shadow': 'inset 0 1px 0 rgba(255, 246, 205, 0.7), 0 0 10px rgba(255, 190, 0, 0.45)',
      '--field-border': 'rgba(255, 200, 0, 0.32)'
    },
    panel: {
      '--theme-glow': 'rgba(255, 196, 0, 0.5)',
      '--theme-glow-strong': 'rgba(255, 196, 0, 0.9)',
      '--theme-name': 'linear-gradient(90deg, #fff 0%, #fff1b8 45%, #ffc800 100%)',
      '--theme-bg-1': 'rgba(255, 160, 40, 0.10)',
      '--theme-bg-2': 'rgba(255, 157, 26, 0.06)',
      '--theme-line': 'rgba(255, 200, 0, 0.85)',
      // ouro, creme, bronze fundo, cobre / âmbar, champanhe, caramelo, mel claro.
      // Amarelo escuro vira oliva: aqui todo escuro puxa para o marrom
      '--tone-1': '#ffc423', '--tone-2': '#ffeeb5', '--tone-3': '#a0651a', '--tone-4': '#d96c2c',
      '--tone-5': '#ff9530', '--tone-6': '#d8b47c', '--tone-7': '#c7883a', '--tone-8': '#ffd67a',
      '--heat-1': '#593214', '--heat-2': '#8d5019', '--heat-3': '#bd771e', '--heat-4': '#eda415', '--heat-5': '#fddf85',
      '--cold': '#b5853f', '--warm': '#ffa81f', '--hot': '#ffe08a'
    },
    intro: { arms: 8, fx: { flame: 0.25, rays: 1, ripple: 0.2, spiral: 0 }, spin: 'step', eye: 'wheel' }
  },

  {
    id: 'mangekyo',
    name: 'Mangekyō',
    // preto e verde, com detalhes em verde-claro
    // Desenho próprio: um shuriken de quatro foices pretas em volta do anel da pupila, com
    // simetria exata de 90 graus. Cada foice tem um vinco de luz no fio de dentro e outro nas
    // costas. As pontas param a 13,6 do centro: a borda verde fica inteira. Gira só o desenho;
    // a luz do globo fica parada.
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="mangekyo">
        <defs>
          <radialGradient id="mk-iris" cx=".36" cy=".32" r=".78"><stop offset="0" stop-color="#8dffa0"/><stop offset=".3" stop-color="#30f08a"/><stop offset=".72" stop-color="#12d86a"/><stop offset="1" stop-color="#069a48"/></radialGradient>
          <radialGradient id="mk-edge" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="13.7"><stop offset=".4" stop-color="#02100a"/><stop offset=".7" stop-color="#0c4c2b"/><stop offset="1" stop-color="#03190e"/></radialGradient>
          <radialGradient id="mk-cut" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="13.7"><stop offset=".42" stop-color="#0a3a22"/><stop offset=".7" stop-color="#1f8a52"/><stop offset="1" stop-color="#0a3a22"/></radialGradient>
          <radialGradient id="mk-shade" cx=".41" cy=".38" r=".66"><stop offset=".6" stop-color="#002a14" stop-opacity="0"/><stop offset="1" stop-color="#002a14" stop-opacity=".3"/></radialGradient>
          <linearGradient id="mk-rim" x1=".15" y1=".12" x2=".85" y2=".88"><stop offset="0" stop-color="#d2ffb0"/><stop offset=".34" stop-color="#5dffa0" stop-opacity="0"/><stop offset=".68" stop-color="#5dffa0" stop-opacity="0"/><stop offset="1" stop-color="#8dff8c" stop-opacity=".7"/></linearGradient>
          <linearGradient id="mk-gloss" x1=".1" y1=".1" x2=".75" y2=".75"><stop offset="0" stop-color="#e2ffd8" stop-opacity=".5"/><stop offset="1" stop-color="#8affb4" stop-opacity="0"/></linearGradient>
        </defs>
        <circle cx="16" cy="16" r="15.5" fill="url(#mk-iris)"/>
        <circle cx="16" cy="16" r="9.87" fill="none" stroke="#005a29" stroke-opacity=".3" stroke-width="10" stroke-dasharray=".11 .3 .16 .42 .08 .25"/>
        <circle cx="16" cy="16" r="9.87" fill="none" stroke="#c8ff9a" stroke-opacity=".3" stroke-width="10" stroke-dasharray=".1 1.7 .13 2.6 .08 1.15"/>
        <circle cx="16" cy="16" r="14.95" fill="none" stroke="#004d22" stroke-opacity=".4" stroke-width=".4"/>
        <g class="emblem-spin">
          <path fill="#02100a" stroke="#00592a" stroke-opacity=".42" stroke-width=".56" stroke-linejoin="round" paint-order="stroke" d="${MANGEKYO}"/>
          <path fill="url(#mk-edge)" d="M18.11 10.48C19.44 7.03 13.39 .42 6.38 6.38C11.62 5.15 16 6.7 18.11 10.48ZM21.52 18.11C24.97 19.44 31.58 13.39 25.62 6.38C26.85 11.62 25.3 16 21.52 18.11ZM13.89 21.52C12.56 24.97 18.61 31.58 25.62 25.62C20.38 26.85 16 25.3 13.89 21.52ZM10.48 13.89C7.03 12.56 .42 18.61 6.38 25.62C5.15 20.38 6.7 16 10.48 13.89Z"/>
          <path fill="url(#mk-cut)" d="M6.38 6.38C10.46 5.81 11.66 10.03 11.9 12.82C12.62 8.42 11.97 5.77 6.38 6.38ZM25.62 6.38C26.19 10.46 21.97 11.66 19.18 11.9C23.58 12.62 26.23 11.97 25.62 6.38ZM25.62 25.62C21.54 26.19 20.34 21.97 20.1 19.18C19.38 23.58 20.03 26.23 25.62 25.62ZM6.38 25.62C5.81 21.54 10.03 20.34 12.82 20.1C8.42 19.38 5.77 20.03 6.38 25.62Z"/>
          <circle cx="16" cy="16" r="3.95" fill="none" stroke="#17a45a" stroke-width=".24"/>
        </g>
        <circle cx="16" cy="16" r="2.9" fill="url(#mk-iris)"/>
        <circle cx="16" cy="16" r="2.75" fill="none" stroke="#00592a" stroke-opacity=".4" stroke-width=".3"/>
        <circle cx="16" cy="16" r="15.3" fill="url(#mk-shade)"/>
        <circle cx="16" cy="16" r="15.1" fill="none" stroke="url(#mk-rim)" stroke-width=".4"/>
        <path fill="url(#mk-gloss)" d="M15.49 1.51A14.5 14.5 0 0 0 1.51 15.49A18.89 18.89 0 0 1 15.49 1.51Z"/>
      </svg>`,
    bar: {
      '--primary': '#1fe077',
      '--secondary': '#9bff5e',
      '--tint': 'rgba(24, 224, 112, 0.17)',
      '--name': 'linear-gradient(90deg, #a8ffcf 0%, #1fe077 55%, #0bb457 100%)',
      '--glow': 'rgba(24, 224, 112, 0.55)',
      '--glow-strong': 'rgba(24, 224, 112, 0.88)',
      '--line': 'rgba(24, 224, 112, 0.85)',
      '--focus': '#9bff5e',
      '--ctl-icon': '#43ec8f',
      '--ctl-border': 'rgba(24, 224, 112, 0.50)',
      '--ctl-bg-hover': 'linear-gradient(180deg, rgba(24, 224, 112, 0.24), rgba(155, 255, 94, 0.08))',
      '--ctl-border-hover': '#9bff5e',
      '--ctl-on-bg': 'linear-gradient(180deg, rgba(64, 236, 140, 0.92), rgba(8, 158, 76, 0.92))',
      '--ctl-on-border': '#9bff5e',
      '--ctl-on-text': '#02130a',
      '--ctl-on-shadow': 'inset 0 1px 0 rgba(214, 255, 230, 0.6), 0 0 10px rgba(24, 224, 112, 0.45)',
      '--field-border': 'rgba(24, 224, 112, 0.35)'
    },
    panel: {
      '--theme-glow': 'rgba(24, 224, 112, 0.55)',
      '--theme-glow-strong': 'rgba(24, 224, 112, 0.88)',
      '--theme-name': 'linear-gradient(90deg, #fff 0%, #c9ffe0 45%, #1fe077 100%)',
      '--theme-bg-1': 'rgba(24, 224, 112, 0.12)',
      '--theme-bg-2': 'rgba(155, 255, 94, 0.05)',
      '--theme-line': 'rgba(24, 224, 112, 0.8)',
      // verde-vivo, verde quase branco, floresta, lima / jade, esmeralda, menta, grama
      '--tone-1': '#12d468', '--tone-2': '#daffc2', '--tone-3': '#12864d', '--tone-4': '#a0f25c',
      '--tone-5': '#48deba', '--tone-6': '#1fb37a', '--tone-7': '#96f0d8', '--tone-8': '#6fc23c',
      '--heat-1': '#03432a', '--heat-2': '#007241', '--heat-3': '#00a453', '--heat-4': '#44d663', '--heat-5': '#bdfb98',
      '--cold': '#1fa98a', '--warm': '#7ee04a', '--hot': '#c6ff9c'
    },
    intro: {
      arms: 4, fx: { flame: 0.8, rays: 0.1, ripple: 0.15, spiral: 1 }, spin: 'evolve', eye: 'globe',
      // quatro tomoe giram e se abrem nas foices do emblema
      relief: `<svg viewBox="0 0 32 32"><path fill="#fff" fill-rule="evenodd" d="${MANGEKYO}M16 13.1A2.9 2.9 0 1 0 16 18.9A2.9 2.9 0 1 0 16 13.1Z"/></svg>`,
      first: `<svg viewBox="0 0 32 32"><g fill="#fff"><path d="M22.03 5.56A2.75 2.75 0 1 1 17.93 7.56C18.16 5.88 14.04 4.87 9.25 4.31C14.07 2.24 18.91 3.76 22.03 5.56ZM26.44 22.03A2.75 2.75 0 1 1 24.44 17.93C26.12 18.16 27.13 14.04 27.69 9.25C29.76 14.07 28.24 18.91 26.44 22.03ZM9.98 26.44A2.75 2.75 0 1 1 14.07 24.44C13.84 26.12 17.96 27.13 22.75 27.69C17.93 29.76 13.09 28.24 9.98 26.44ZM5.56 9.97A2.75 2.75 0 1 1 7.56 14.07C5.88 13.84 4.87 17.96 4.31 22.75C2.24 17.93 3.76 13.09 5.56 9.97Z"/><circle cx="16" cy="16" r="3.6"/></g><circle cx="16" cy="16" r="9.3" fill="none" stroke="#fff" stroke-width="1.2"/></svg>`
    }
  },

  {
    id: 'rinnegan',
    name: 'Rinnegan',
    // preto e roxo, com detalhes em orquídea
    // Desenho próprio: as ondas concêntricas do Rinnegan como cristas de metal molhado (o brilho
    // sobe no alto de cada uma e some no pé) e seis tomoe pretos facetados, com simetria exata
    // de 60 graus. O anel de fora termina a 13,75 do centro: a borda roxa fica inteira.
    // Gira só o preto; a luz fica parada.
    emblem: `
      <svg viewBox="0 0 32 32" data-emblem="rinnegan">
        <defs>
          <radialGradient id="rn-iris" cx=".36" cy=".32" r=".78"><stop offset="0" stop-color="#cf96ff"/><stop offset=".32" stop-color="#b25eff"/><stop offset=".76" stop-color="#a24bff"/><stop offset="1" stop-color="#9238fa"/></radialGradient>
          <radialGradient id="rn-lit" gradientUnits="userSpaceOnUse" cx="15.6" cy="15.6" r="15.5"><stop offset=".161" stop-color="#dca6ff" stop-opacity="0"/><stop offset=".209" stop-color="#dca6ff" stop-opacity=".5"/><stop offset=".257" stop-color="#dca6ff" stop-opacity="0"/><stop offset=".346" stop-color="#dca6ff" stop-opacity="0"/><stop offset=".434" stop-color="#dca6ff" stop-opacity=".5"/><stop offset=".521" stop-color="#dca6ff" stop-opacity="0"/><stop offset=".604" stop-color="#dca6ff" stop-opacity="0"/><stop offset=".706" stop-color="#dca6ff" stop-opacity=".5"/><stop offset=".807" stop-color="#dca6ff" stop-opacity="0"/></radialGradient>
          <radialGradient id="rn-foot" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="15.5"><stop offset=".152" stop-color="#2b0070" stop-opacity=".28"/><stop offset=".193" stop-color="#2b0070" stop-opacity="0"/><stop offset=".225" stop-color="#2b0070" stop-opacity="0"/><stop offset=".266" stop-color="#2b0070" stop-opacity=".28"/><stop offset=".33" stop-color="#2b0070" stop-opacity=".28"/><stop offset=".381" stop-color="#2b0070" stop-opacity="0"/><stop offset=".486" stop-color="#2b0070" stop-opacity="0"/><stop offset=".537" stop-color="#2b0070" stop-opacity=".28"/><stop offset=".585" stop-color="#2b0070" stop-opacity=".28"/><stop offset=".637" stop-color="#2b0070" stop-opacity="0"/><stop offset=".775" stop-color="#2b0070" stop-opacity="0"/><stop offset=".826" stop-color="#2b0070" stop-opacity=".28"/><stop offset=".887" stop-color="#2b0070" stop-opacity=".3"/><stop offset=".913" stop-color="#2b0070" stop-opacity="0"/></radialGradient>
          <linearGradient id="rn-cut" x1=".15" y1=".12" x2=".85" y2=".88"><stop offset=".1" stop-color="#430f9e"/><stop offset=".55" stop-color="#6426cc"/><stop offset=".95" stop-color="#a052fa"/></linearGradient>
          <radialGradient id="rn-facet" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="15.5"><stop offset=".49" stop-color="#12032a"/><stop offset=".658" stop-color="#3a1079"/><stop offset=".735" stop-color="#250a55"/></radialGradient>
          <radialGradient id="rn-pupil" gradientUnits="userSpaceOnUse" cx="15.2" cy="15" r="3.64"><stop offset=".542" stop-color="#0a0212"/><stop offset="1" stop-color="#421390"/></radialGradient>
          <radialGradient id="rn-shade" cx=".41" cy=".38" r=".66"><stop offset=".6" stop-color="#1c0050" stop-opacity="0"/><stop offset="1" stop-color="#1c0050" stop-opacity=".26"/></radialGradient>
          <linearGradient id="rn-rim" x1=".15" y1=".12" x2=".85" y2=".88"><stop offset="0" stop-color="#e2baff"/><stop offset=".34" stop-color="#b76bff" stop-opacity="0"/><stop offset=".68" stop-color="#b060ff" stop-opacity="0"/><stop offset="1" stop-color="#dc8cff" stop-opacity=".8"/></linearGradient>
          <linearGradient id="rn-ring" x1=".15" y1=".12" x2=".85" y2=".88"><stop offset="0" stop-color="#a066f8" stop-opacity=".72"/><stop offset=".42" stop-color="#6a2bd0" stop-opacity="0"/><stop offset=".7" stop-color="#6a2bd0" stop-opacity="0"/><stop offset="1" stop-color="#9a50ff" stop-opacity=".5"/></linearGradient>
          <linearGradient id="rn-gloss" x1=".12" y1=".12" x2=".62" y2=".62"><stop offset="0" stop-color="#ecd2ff" stop-opacity=".55"/><stop offset="1" stop-color="#c888ff" stop-opacity="0"/></linearGradient>
        </defs>
        <circle cx="16" cy="16" r="15.5" fill="url(#rn-iris)"/>
        <circle cx="16" cy="16" r="7.6" fill="none" stroke="#4a10b0" stroke-opacity=".24" stroke-width="10.4" stroke-dasharray=".11 .3 .16 .42 .08 .25"/>
        <circle cx="16" cy="16" r="14" fill="url(#rn-lit)"/>
        <circle cx="16.13" cy="16.13" r="8.7" fill="none" stroke="#e6bcff" stroke-opacity=".6" stroke-width=".78"/>
        <circle cx="16" cy="16" r="8.7" fill="none" stroke="url(#rn-cut)" stroke-width=".74"/>
        <circle cx="16" cy="16" r="14.6" fill="url(#rn-foot)"/>
        <circle cx="16" cy="16" r="14.95" fill="none" stroke="#3a0a94" stroke-opacity=".28" stroke-width=".4"/>
        <path fill="url(#rn-gloss)" d="M16 1.4A14.6 14.6 0 0 0 1.4 16A16.5 16.5 0 0 1 16 1.4Z"/>
        <g class="emblem-spin">
          <path fill="#0a0212" stroke="#3a0a90" stroke-opacity=".36" stroke-width=".46" stroke-linejoin="round" paint-order="stroke" d="${RINNEGAN}"/>
          <path fill="url(#rn-facet)" d="M10.03 6.13C10.76 5.63 11.57 5.27 12.42 5.04C13.27 4.81 14.16 4.7 15.03 4.77C15.9 4.83 16.8 5.07 17.43 5.6C18.05 6.14 18.32 7.04 18.12 7.85C18.32 7.04 17.62 6.32 17.06 6.04C16.5 5.75 15.73 5.64 14.97 5.57C14.21 5.5 13.37 5.36 12.52 5.43C11.67 5.51 11.06 6.08 10.03 6.13ZM21.56 5.89C22.36 6.28 23.07 6.8 23.7 7.42C24.32 8.04 24.86 8.76 25.24 9.54C25.62 10.33 25.86 11.23 25.72 12.04C25.57 12.85 24.92 13.53 24.12 13.77C24.92 13.53 25.19 12.56 25.16 11.94C25.13 11.31 24.84 10.59 24.52 9.9C24.2 9.2 23.9 8.4 23.41 7.71C22.92 7.01 22.12 6.76 21.56 5.89ZM27.54 15.76C27.6 16.64 27.51 17.53 27.28 18.38C27.06 19.23 26.7 20.05 26.21 20.78C25.72 21.5 25.07 22.16 24.29 22.43C23.51 22.71 22.6 22.49 22 21.92C22.6 22.49 23.58 22.24 24.1 21.9C24.62 21.56 25.1 20.95 25.54 20.32C25.99 19.7 26.53 19.05 26.89 18.27C27.25 17.5 27.06 16.68 27.54 15.76ZM21.97 25.87C21.24 26.37 20.43 26.73 19.58 26.96C18.73 27.19 17.84 27.3 16.97 27.23C16.1 27.17 15.2 26.93 14.57 26.4C13.95 25.86 13.68 24.96 13.88 24.15C13.68 24.96 14.38 25.68 14.94 25.96C15.5 26.25 16.27 26.36 17.03 26.43C17.79 26.5 18.63 26.64 19.48 26.57C20.33 26.49 20.94 25.92 21.97 25.87ZM10.44 26.11C9.64 25.72 8.93 25.2 8.3 24.58C7.68 23.96 7.14 23.24 6.76 22.46C6.38 21.67 6.14 20.77 6.28 19.96C6.43 19.15 7.08 18.47 7.88 18.23C7.08 18.47 6.81 19.44 6.84 20.06C6.87 20.69 7.16 21.41 7.48 22.1C7.8 22.8 8.1 23.6 8.59 24.29C9.08 24.99 9.88 25.24 10.44 26.11ZM4.46 16.24C4.4 15.36 4.49 14.47 4.72 13.62C4.94 12.77 5.3 11.95 5.79 11.22C6.28 10.5 6.93 9.84 7.71 9.57C8.49 9.29 9.4 9.51 10 10.08C9.4 9.51 8.42 9.76 7.9 10.1C7.38 10.44 6.9 11.05 6.46 11.68C6.01 12.3 5.47 12.95 5.11 13.73C4.75 14.5 4.94 15.32 4.46 16.24Z"/>
          <g fill="none" stroke="#0a0212"><circle cx="16" cy="16" r="4.62" stroke-width=".98"/><circle cx="16" cy="16" r="13.28" stroke-width=".94"/></g>
        </g>
        <circle cx="16" cy="16" r="2.35" fill="url(#rn-pupil)"/>
        <circle cx="16" cy="16" r="13.48" fill="none" stroke="url(#rn-ring)" stroke-width=".3"/>
        <circle cx="16" cy="16" r="4.86" fill="none" stroke="url(#rn-ring)" stroke-width=".26"/>
        <circle cx="16" cy="16" r="15.3" fill="url(#rn-shade)"/>
        <circle cx="16" cy="16" r="15.1" fill="none" stroke="url(#rn-rim)" stroke-width=".4"/>
      </svg>`,
    bar: {
      '--primary': '#a855ff',
      '--secondary': '#ea7bff',
      '--tint': 'rgba(168, 85, 255, 0.17)',
      '--name': 'linear-gradient(90deg, #e2c8ff 0%, #a855ff 55%, #8226f0 100%)',
      '--glow': 'rgba(168, 85, 255, 0.55)',
      '--glow-strong': 'rgba(168, 85, 255, 0.88)',
      '--line': 'rgba(168, 85, 255, 0.85)',
      '--focus': '#ea7bff',
      '--ctl-icon': '#bd80ff',
      '--ctl-border': 'rgba(168, 85, 255, 0.50)',
      '--ctl-bg-hover': 'linear-gradient(180deg, rgba(168, 85, 255, 0.24), rgba(234, 123, 255, 0.08))',
      '--ctl-border-hover': '#ea7bff',
      '--ctl-on-bg': 'linear-gradient(180deg, rgba(182, 104, 255, 0.92), rgba(110, 24, 214, 0.92))',
      '--ctl-on-border': '#ea7bff',
      '--ctl-on-text': '#ffffff',
      '--ctl-on-shadow': 'inset 0 1px 0 rgba(238, 218, 255, 0.6), 0 0 10px rgba(168, 85, 255, 0.45)',
      '--field-border': 'rgba(168, 85, 255, 0.35)'
    },
    panel: {
      '--theme-glow': 'rgba(168, 85, 255, 0.55)',
      '--theme-glow-strong': 'rgba(168, 85, 255, 0.88)',
      '--theme-name': 'linear-gradient(90deg, #fff 0%, #e8d5ff 45%, #a855ff 100%)',
      '--theme-bg-1': 'rgba(168, 85, 255, 0.12)',
      '--theme-bg-2': 'rgba(234, 123, 255, 0.05)',
      '--theme-line': 'rgba(168, 85, 255, 0.8)',
      // violeta, orquídea claro, índigo-violeta fundo, orquídea / lavanda, violeta-azulado, ameixa, lilás claro
      '--tone-1': '#ac5fff', '--tone-2': '#f6c6fb', '--tone-3': '#6f4bf0', '--tone-4': '#ea7bff',
      '--tone-5': '#baa3ff', '--tone-6': '#948cff', '--tone-7': '#d053c3', '--tone-8': '#e2c8ff',
      '--heat-1': '#361f77', '--heat-2': '#6533c5', '--heat-3': '#a056f7', '--heat-4': '#d18cff', '--heat-5': '#f0ccff',
      '--cold': '#7f74ff', '--warm': '#e07bff', '--hot': '#f7c8ff'
    },
    intro: {
      arms: 6, fx: { flame: 0.2, rays: 0, ripple: 1, spiral: 0.35 }, spin: 'evolve', eye: 'globe',
      // só os anéis, como ondas na água; no giro, os seis tomoe brotam deles
      relief: `<svg viewBox="0 0 32 32"><path fill="#fff" d="${RINNEGAN}"/><g fill="none" stroke="#fff"><circle cx="16" cy="16" r="4.62" stroke-width="1.1"/><circle cx="16" cy="16" r="8.7" stroke-width=".74" stroke-opacity=".6"/><circle cx="16" cy="16" r="13.22" stroke-width="1.1"/></g></svg>`,
      first: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="2.6" fill="#fff"/><g fill="none" stroke="#fff"><circle cx="16" cy="16" r="5.2" stroke-width="1.3"/><circle cx="16" cy="16" r="9.1" stroke-width="1.3"/><circle cx="16" cy="16" r="13.1" stroke-width="1.3"/></g></svg>`
    }
  }
];
