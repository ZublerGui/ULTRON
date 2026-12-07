# ULTRON (barra no topo do Windows)

Protótipo de assistente: barra de vidro fixa no topo da tela, inicia com o Windows.
Stack: Electron + HTML/CSS/JS puro.

## Rodar em desenvolvimento
    npm install
    npm start

## Gerar o instalador (inicia com o Windows)
    npm run build
Instale o .exe que aparece em `dist/`. Na primeira execução o Jarvis se registra para iniciar com o Windows.
Dá para desligar pelo ícone da bandeja (Iniciar com o Windows).

## Atalhos
- Ctrl+Alt+J: foca o campo de comando
- Ícone da bandeja: mostrar/ocultar, iniciar com o Windows, sair

## Onde ligar o Claude depois
Tudo passa por `brain.js` (função `ask`). Troque o corpo dela pela chamada à API.

## Se o vidro não aparecer borrado
Precisa de Windows 11 22H2+. Em versões antigas o app usa vidro simulado em CSS automaticamente.
Para testar o modo simulado: defina a variável JARVIS_FALLBACK=1 antes do `npm start`.
