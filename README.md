# ULTRON (barra no topo do Windows)

Protótipo de assistente: barra de vidro fixa no topo da tela, inicia com o Windows.
Stack: Electron + HTML/CSS/JS puro.

## Rodar em desenvolvimento
    npm install
    npm start

## Gerar o executável para Windows (para passar a outras pessoas)
Só Windows 10/11 64 bits (x64). Precisa de Node.js só na máquina que gera o build;
quem recebe o `.exe` não precisa instalar nada (o Electron/Node vão dentro).

    npm install
    npm run dist:win      # gera os dois .exe com a versão atual
    npm run release       # sobe a versão (patch) e gera de novo

Saem em `dist/`:
- `ULTRON Setup x.y.z.exe`: instalador (recomendado). Instala só para o usuário,
  sem pedir administrador, cria atalho e inicia com o Windows.
- `ULTRON x.y.z Portable.exe`: roda direto, sem instalar. Abre um pouco mais devagar
  (descompacta numa pasta temporária a cada início). Se "Iniciar com o Windows"
  estiver ligado, o boot aponta para o próprio `.exe` portable: não mova o arquivo
  depois, ou desligue a opção pela bandeja.

Mande só esses `.exe` (não a pasta `win-unpacked`, nem `.blockmap`/`latest.yml`).
Os executáveis não são assinados: na primeira vez o Windows SmartScreen mostra
"O Windows protegeu o computador". É só clicar em **Mais informações → Executar assim mesmo**.

O build não leva chave nem token nenhum. O app funciona sem configuração; o token do
GitHub (opcional, para o painel ver repositórios privados) cada pessoa coloca nas
configurações do Painel, e ele fica criptografado no Windows dela.

Testar o executável gerado (Playwright abre o `dist/win-unpacked/ULTRON.exe`, com
dados isolados, e confere que a barra sobe e responde):

    npm run test:e2e

## Instalar na sua máquina (inicia com o Windows)
Instale o `ULTRON Setup x.y.z.exe` que aparece em `dist/`. Ele vai para
`%LOCALAPPDATA%\Programs\ultron-bar`. A cada início, o ULTRON instalado regrava a
entrada `ULTRON` em `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` apontando
para o próprio executável, então depois de reinstalar o boot sempre abre a versão
nova. Dá para desligar pelo ícone da bandeja (Iniciar com o Windows), e a escolha fica salva.

Se o build falhar extraindo o `winCodeSign` ("Cannot create symbolic link"), extraia
o pacote em `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`
ignorando os `.dylib`, ou ative o Modo de Desenvolvedor do Windows.

## Espaço reservado no topo
`appbar.js` registra a janela como AppBar do Windows (o mesmo mecanismo da barra de
tarefas). O Windows reserva a faixa do topo: janelas maximizadas e os ícones da
área de trabalho ficam abaixo da barra. Ocultar a barra pela bandeja devolve o espaço.
Quando um jogo ou vídeo entra em tela cheia, a barra sai da frente.

## Painel
O botão **Painel** na barra (ou "Abrir painel" no ícone da bandeja) abre uma janela
sólida que ocupa toda a área útil da tela: começa logo abaixo da barra e termina
acima da barra de tarefas, sem cobrir nenhuma das duas. Ela não abre com o Windows;
só nasce quando você clica, e fecha pelo mesmo botão, pelo X ou pela tecla Esc.

- Clima (Open-Meteo, sem chave): temperatura, sensação, umidade, vento, UV,
  próximas 24 h e 7 dias.
- GitHub: linguagens em rosca, mapa de dias de trabalho colorido por horas,
  ritmo por horário e por dia da semana, repositórios com mais commits.
  As horas são estimadas pelos horários dos commits (o GitHub não registra horas).
  Sem token só entram repositórios públicos; com um token somente leitura entram
  os privados. O token fica criptografado pelo Windows (safeStorage).
- Calendário com marcações, tarefas, CPU, RAM, disco e tempo ligado.

Configurações, marcações e tarefas ficam em `%APPDATA%\ULTRON\dashboard.json`.
Código: `dashboard/` (processo principal) e `renderer/dashboard/` (interface).

## Atalhos
- Ctrl+Alt+U: foca o campo de comando
- Ícone da bandeja: mostrar/ocultar, iniciar com o Windows, sair

## Onde ligar o Claude depois
Tudo passa por `brain.js` (função `ask`). Troque o corpo dela pela chamada à API.

## O vidro
A janela é transparente e o vidro inteiro é desenhado em `renderer/styles.css`
(fumê, reflexo, grão, espessura das bordas). A opacidade do fumê fica em
`--smoke-top` e `--smoke-bottom`: aumente para mais leitura, diminua para ver mais o fundo.
