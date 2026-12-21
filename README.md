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

Os screenshots da barra em cada tema (sobre um wallpaper claro e um escuro) ficam em
`screenshots/`, fora do git (ou na pasta da variável `ULTRON_SHOTS`).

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

## Temas
Layout da barra: imagem e nome ULTRON na ponta esquerda e, a uma distância fixa do
nome, **Wallpaper** e **Cofre**; o símbolo da Central no centro exato da barra; à
direita **Painel** e **Tema** e, à mesma distância, as informações adicionais: hora e
dia (`SEG, 21 DEZ`, mesma fonte e cor da hora, um pouco menor). CPU e RAM ficam no Painel.
A distância é a variável `--group-gap` em `renderer/styles.css`.

O botão **Tema** mostra o emblema do tema ativo (parado; quem gira é a imagem ao lado
do nome) e abre o seletor: uma fileira de pastilhas, uma por tema, que sai à
esquerda de Painel/Tema (na altura da barra). Clique no tema para
trocar; Esc, clicar fora ou trocar de janela fecha o seletor. O tema escolhido fica
salvo em `%APPDATA%\ULTRON\prefs.json` (chave `theme`) e volta ao reabrir o app.
Ele vale para a barra inteira e, no Painel e no Cofre, para a imagem, o nome e as
cores do cabeçalho e do brilho de fundo (o corpo deles continua escuro por causa dos gráficos).

A barra é sempre vidro fumê transparente (o wallpaper aparece atrás) com texto branco
e halo escuro, legível sobre fundo claro ou escuro. O tema é só uma pitada de cor: o
nome ULTRON, a imagem e o brilho dela, o fio de luz embaixo, o ícone, a borda, o hover
e o estado ligado dos botões (Tema, Cofre, Wallpaper, Painel), e o símbolo da Central. A Central inteira (HUD, linha de áudio, painéis) usa as mesmas
cores `--primary` e `--secondary` do tema. Temas que vêm com o app:
- **Sharingan**: 60% preto, 30% vermelho, 10% laranja (imagem escolhida pelo dono, vetorizada
  em SVG: disco vermelho, pupila vermelha com anel preto, três lâminas pretas e anel fino).
- **Dharmachakra**: 60% branco, 30% amarelo, 10% azul (roda de oito raios com alças,
  desenho próprio em SVG).

### Adicionar um tema novo
Tudo fica em `renderer/themes/themes.js`: cada tema é um objeto da lista
`ULTRON_THEMES`. Copie um dos que existem para o fim da lista e troque:

1. `id` (minúsculas, números e hífen; é o que fica salvo) e `name` (aparece no seletor).
2. `emblem`: o SVG da imagem ao lado do nome (também vira o ícone do botão Tema e o da pastilha do tema no seletor), com `viewBox="0 0 32 32"` (desenho em 32×32, centro em 16,16; para ele aparecer maior no mesmo espaço, recorte o `viewBox` em volta do centro, como o Dharmachakra faz). Coloque
   `class="emblem-spin"` no grupo que deve girar (mesma animação e velocidade de
   todos os temas). Use atributos (`fill`, `stroke`...), não `style=""` (o CSP bloqueia),
   e prefixe os `id` internos (`<defs>`) com algo do tema para não colidir.
   Desenhe a arte você mesmo: não embuta imagens de terceiros, o app é distribuído.
3. `bar`: os acentos da barra. A lista completa, com o valor neutro de cada uma,
   está no `:root` de `renderer/styles.css`. Um tema normalmente só traz `--primary`,
   `--secondary`, `--tint` (brilho fraco atrás da imagem), `--name`, `--glow`,
   `--glow-strong`, `--line`, `--focus`, `--ctl-icon`, `--ctl-border`,
   `--ctl-bg-hover`, `--ctl-border-hover`, `--ctl-on-*` (botão ligado),
   `--field-border` e `--meter-*`. Não mude o vidro (`--smoke-*`) nem o texto
   (`--text`, `--muted`): eles são iguais em todos os temas para a barra continuar
   transparente e legível.
4. `panel`: variáveis do Painel e do Cofre (`--theme-glow`, `--theme-glow-strong`,
   `--theme-name`, `--theme-bg-1`, `--theme-bg-2`, `--theme-line`; base no `:root` de
   `renderer/dashboard/dashboard.css`).

Não precisa mexer em mais nada: o seletor se monta sozinho a partir da lista. O primeiro
tema da lista é o padrão. Rode `npm run dist:win` e `npm run test:e2e`.

## Central ULTRON
O símbolo no centro da barra (um núcleo com anel de seis arcos), o Ctrl+Alt+U ou
"Abrir Central ULTRON" na bandeja abrem a Central: um HUD holográfico procedural que
cobre a área útil da tela, sobre um véu escuro (a área de trabalho aparece de leve).
Fecha pelo símbolo, pelo X, pelo atalho ou pela tecla Esc; o microfone desliga junto.

- **Núcleo**: anéis de segmentos, marcas, varredura, hexágono e partículas em órbita,
  tudo desenhado em código (canvas, 60 fps). Acelera pensando, pulsa ouvindo e falando.
  Em volta do núcleo, um anel deformado pelos graves.
- **Linha de áudio**: uma linha reta embaixo do núcleo, centralizada. Em silêncio fica
  parada; com voz acima do ruído de fundo ela vira a forma de onda do microfone mais uma
  onda larga empurrada pelos **graves (20–250 Hz)**. Embaixo dela, centralizada, a barra
  GRAVES cresce do meio para os lados com os graves, com o valor em dB.
  Com o ULTRON falando, a linha ondula na cor secundária, no ritmo das palavras.
- **Detector de voz**: energia acima do ruído de fundo (que se ajusta sozinho), com
  histerese. Começo da fala: 0,12 s acima do limiar; fim: 0,8 s de silêncio. Trechos com
  menos de 0,45 s de voz (tecla, tosse) são descartados.
- **Transcrição**: Whisper (modelo `onnx-community/whisper-base`) rodando no próprio PC,
  num worker, pela GPU (WebGPU) ou, sem ela, pela CPU. O áudio nunca sai do computador.
  O modelo (~80 MB) é baixado do Hugging Face na primeira vez e fica em cache.
- **Claude**: o texto vai para o Claude Opus 5.5 (`brain.js`), em streaming, com esforço
  baixo (é conversa falada). A resposta aparece aos pedaços na Transcrição e já vai sendo
  falada frase a frase pela voz pt-BR do Windows, um tom abaixo. Enquanto o ULTRON fala,
  o microfone não escuta (senão ele ouviria a si mesmo); Esc corta a fala.
  Falar ou digitar durante uma resposta cancela a anterior. "Nova" zera a conversa
  (ela também recomeça depois de 30 min parada).
- **Quadros da esquerda** (mesma largura, mesma distância, alinhados com a Transcrição):
  - **Claude**: status, modelo, tokens desta conversa (enviados ↑ e recebidos ↓), limite
    de tokens por minuto que a conta ainda tem (vem nos cabeçalhos de cada resposta) e o
    usuário do Windows. Saldo de créditos a API não informa para uma chave comum: veja em
    console.anthropic.com.
  - **Computador** (`central/system.js`, só mede com a Central aberta, a cada 2 s):
    armazenamento, memória RAM, CPU e GPU com barrinha de uso (GPU NVIDIA pelo
    `nvidia-smi`; outras placas só pelo nome), internet (placa e velocidade do link),
    download e upload em tempo real. Download marca "baixando" quando recebe mais de
    400 KB/s por 4 s seguidos.
  - **Central**: microfone, voz (detector), graves, ruído de fundo, transcrição e a voz
    do ULTRON.
- **Transcrição**: cada mensagem num balão fechado; você à direita, o ULTRON à esquerda.
  Embaixo, um campo para digitar.
- Botões: Microfone (ou tecla M), Voz (respostas faladas ou só texto), Nova, Claude (chave).

### Chave do Claude
Botão **Claude** na Central: cole uma chave da API da Anthropic (crie em
console.anthropic.com → API Keys). Ela fica em `%APPDATA%\ULTRON\claude.json`,
criptografada pelo Windows (safeStorage), e nunca volta para a interface. Sem chave
salva, o app usa a variável `ANTHROPIC_API_KEY` (ou o login do `ant auth login`), se houver.
O build não leva chave nenhuma: cada pessoa coloca a sua.

### Como funciona por dentro
- `central/index.js`: janela, IPC, chave e o protocolo `ultron://app/` (serve a pasta
  `renderer/` com COOP/COEP, assim a página fica isolada e o Whisper usa várias threads).
  A janela tem sessão própria (`persist:central`): só ela pode pedir o microfone, e só áudio.
- `brain.js`: a conversa com o Claude (histórico, streaming, erros em português).
- `renderer/central/`: o HUD (`central.js`), o estilo e o worker do Whisper (`stt-worker.js`).
- `renderer/central/vendor/`: transformers.js e o ONNX Runtime, copiados do `node_modules`
  por `scripts/vendor-stt.js` (roda sozinho no `npm start` e no build; fica fora do git).

Testes: `tests/central.spec.js` usa um microfone falso (uma pergunta gravada pela voz do
Windows) e confere o símbolo, o HUD, o detector de voz, a transcrição e o aviso de chave.
Com `ULTRON_DEV=1` ele roda direto do código, sem build.

## Atalhos
- Ctrl+Alt+U: abre/fecha a Central ULTRON
- Na Central: Esc fecha (ou corta a fala), M liga/desliga o microfone
- Ícone da bandeja: mostrar/ocultar, Central, Painel, Cofre, iniciar com o Windows, sair

## O vidro
A janela é transparente e o vidro inteiro é desenhado em `renderer/styles.css`
(fumê, reflexo, grão, espessura das bordas). A opacidade do fumê fica em
`--smoke-top` e `--smoke-bottom`: aumente para mais leitura, diminua para ver mais o fundo.
