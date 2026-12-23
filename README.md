# ULTRON

Uma barra de vidro no topo do Windows que junta assistente de voz com o Claude, painel do GitHub
e do clima, cofre de senhas e atalhos, tudo a um clique.

![Central ULTRON aberta sob a barra: um planeta de partículas vermelhas no centro, medidores do Claude e do computador à esquerda e uma conversa sobre Marte à direita](docs/prints/central.webp)

*Todos os prints usam dados inventados.*

## O que ele faz

### Barra sempre no topo
Fica fixa no alto da tela, e as janelas maximizadas se encaixam embaixo dela. Mostra a hora e o dia,
abre o Wallpaper Engine, a pasta da Área de Trabalho e o WhatsApp, e leva ao Cofre, ao Painel e à
Central (o símbolo do meio). Os botões "Em breve" são espaços reservados para funções futuras.

![A barra do ULTRON no topo de uma área de trabalho e, embaixo, os dois lados dela ampliados: Wallpaper, Cofre, Desktop, símbolo da Central, WhatsApp, Painel, Tema, hora e data](docs/prints/barra.webp)

### Central: converse com o Claude por voz ou texto
A tela do print lá de cima. Você fala, o Whisper transcreve no próprio computador e o Claude responde
em texto e em voz alta. Ela também mostra o uso de CPU, GPU, memória, disco e internet. Precisa de
uma chave da API da Anthropic, que cada pessoa coloca a sua.

Ela abre com uma animação que muda conforme o tema:

![Animação de abertura da Central: uma linha de luz vira um olho vermelho, o nome ULTRON aparece e a câmera entra pela pupila até a Central](docs/prints/abertura.webp)

### Painel: GitHub, clima e agenda
Reúne commits, horas estimadas, linguagens, ritmo de trabalho e repositórios do seu GitHub, a
previsão do tempo da sua cidade, calendário, tarefas e o uso do computador.

![Painel em verde com clima, gráfico de linguagens, números do GitHub, mapa de dias de trabalho, ritmo por horário, repositórios, tarefas e calendário](docs/prints/painel.webp)

### Cofre de senhas
Guarda usuários, senhas, links e notas em um arquivo criptografado no seu computador, aberto só com
a senha mestra. As senhas ficam escondidas até você pedir para ver ou copiar.

![Cofre em dourado com cinco entradas fictícias à esquerda e, à direita, os campos de uma delas com a senha mascarada](docs/prints/cofre.webp)

### Quatro temas
Sharingan, Dharmachakra, Mangekyō e Rinnegan. O botão Tema se abre na própria barra e a cor muda na
hora em todas as telas.

![A barra nos quatro temas, vermelho, dourado, verde e roxo, com o botão Tema aberto mostrando um olho para cada um](docs/prints/temas.webp)

## Como instalar

Funciona no Windows 10 e 11 de 64 bits. Ainda não há instalador pronto para baixar aqui: você gera o
seu, com o [Node.js](https://nodejs.org) e o Git instalados.

    git clone https://github.com/ZublerGui/ULTRON.git
    cd ULTRON
    npm install
    npm run dist:win

Depois abra o `ULTRON Setup x.y.z.exe` que aparece na pasta `dist/`. Ele instala só para o seu usuário,
sem pedir administrador, e passa a iniciar com o Windows (dá para desligar no ícone da bandeja).
O executável não é assinado, então o Windows pode avisar na primeira vez: clique em
**Mais informações → Executar assim mesmo**.

Tudo abre sem configurar nada. Para usar cada parte por completo:
- **Clima**: escolha a cidade nas configurações do Painel.
- **GitHub**: informe seu usuário no mesmo lugar; um token somente leitura, opcional, inclui os repositórios privados.
- **Central**: cole sua chave da Anthropic no botão **Claude**.

---

# Detalhes técnicos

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

Os testes não aparecem na tela: eles abrem o app com `--ultron-hidden` (`hidden.js`). Nesse
modo tudo roda de verdade, no ritmo do monitor, mas as janelas ficam 100% transparentes, sem
receber mouse nem foco, fora da barra de tarefas e sem som, e o app não reserva o topo da
tela, não cria ícone na bandeja, não registra o atalho e não mexe no início automático nem na
área de transferência. Todo teste ou script novo que abra o app deve usar o mesmo argumento.

Por isso os testes rodam ao mesmo tempo; só o da abertura (que mede a fluidez quadro a quadro)
e o de consumo rodam sozinhos, no fim. Para rodar um só: `npx playwright test themes`.

Os screenshots da barra em cada tema (sobre um wallpaper claro e um escuro) e da abertura
da Central ficam em `screenshots/`, fora do git (ou na pasta da variável `ULTRON_SHOTS`).

Os prints deste README ficam em `docs/prints/` e são refeitos por `scripts/prints.js`, a partir do
executável de `dist/win-unpacked`, também invisível, com pasta de dados temporária e dados inventados:

    npm run prints                  # todos
    npm run prints -- cofre temas   # só alguns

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

## Botões da barra
Layout: imagem e nome ULTRON na ponta esquerda e, a uma distância fixa do nome,
**Wallpaper**, **Cofre**, **Desktop** e um **Em breve**; o símbolo da Central no centro
exato da barra; à direita um **Em breve**, **WhatsApp**, **Painel** e **Tema** e, à
mesma distância, as informações adicionais: hora e dia (`SEG, 21 DEZ`, mesma fonte e
cor da hora, um pouco menor). CPU e RAM ficam no Painel.
A distância nome → botões (e botões → hora) é `--group-gap` e a distância de um botão
para o outro é `--btn-gap` (25,6 px), ambas em `renderer/styles.css`. Em telas com menos de
1300 px de largura (já com a escala do Windows) os **Em breve** somem e os botões se juntam,
para tudo caber com o símbolo no centro.

- **Desktop** abre a pasta `C:\Users\<usuário>\Desktop` no Explorador (se ela não
  existir, a Área de Trabalho que o Windows usa).
- **WhatsApp** abre o WhatsApp Desktop (o da Microsoft Store, pelo id do app; se não
  houver, o instalador antigo ou o protocolo `whatsapp:`). Se não abrir, o status avisa.
- **Em breve** (borda tracejada, mais apagados): espaços reservados para as próximas
  funções. Para usar um, troque o ícone, o texto e o `id` em `renderer/index.html` e
  ligue o clique em `renderer/renderer.js`.

Código: `launchers.js` (Desktop e WhatsApp, só alvos fixos; nada vem do renderer).

## Temas
O botão **Tema** mostra o emblema do tema ativo (parado; quem gira é a imagem ao lado
do nome). Tudo acontece dentro da barra, sem abrir janela nem cobrir a tela:
- **clique**: o próprio botão se abre e vira a fileira de olhos, um por tema, com um traço
  aceso embaixo do atual. Clicar num olho troca na hora e a fileira se fecha;
- **roda do mouse** em cima do botão: passa para o próximo tema ou volta ao anterior;
- **teclado**: com a fileira aberta, as setas trocam. Esc ou clicar fora fecha.

Código: `renderer/renderer.js` (a fileira se monta a partir da lista de temas). O tema
escolhido fica salvo em `%APPDATA%\ULTRON\prefs.json` (chave `theme`) e volta ao reabrir o app.
Ele vale para a barra inteira, para a Central e para o Painel e o Cofre por dentro: cada área
(clima, linguagens, GitHub, dias de trabalho, ritmo, repositórios, tarefas, calendário) e cada
número tem um tom diferente da mesma família de cor. O fundo e o texto continuam neutros.
Não segue o tema o que perderia o sentido: excluir e fechar são vermelhos em todos, a fatia
"Outros" da rosca é cinza e a foto do GitHub é a sua.

A barra é sempre vidro fumê transparente (o wallpaper aparece atrás) com texto branco
e halo escuro, legível sobre fundo claro ou escuro. O tema é só uma pitada de cor: o
nome ULTRON, a imagem e o brilho dela, o fio de luz embaixo, o ícone, a borda, o hover
e o estado ligado dos botões (Wallpaper, Cofre, Desktop, WhatsApp, Painel, Tema), e o símbolo da Central. A Central inteira (HUD, linha de áudio, painéis) usa as mesmas
cores `--primary` e `--secondary` do tema. Temas que vêm com o app:
- **Sharingan**: vermelho e preto, com detalhes laranja (Mangekyō de três lâminas em gancho,
  que se encadeiam em volta da pupila; a borda do olho fica inteira).
- **Dharmachakra**: dourado e preto, com detalhes âmbar (o leme do Mahoraga: roda de oito
  raios que passam do aro e viram manoplas, sobre uma íris dourada).
- **Mangekyō**: verde e preto, com detalhes verde-claro (shuriken de quatro lâminas curvas).
- **Rinnegan**: roxo e preto, com detalhes orquídea (anéis em relevo com seis tomoe).

Todos são desenhos próprios em SVG, com o mesmo tamanho de disco. A regra das cores é a mesma em todos: a cor
principal, preto e tons vizinhos dela, nada de cor contrastante (o teste confere).

### Adicionar um tema novo
Tudo fica em `renderer/themes/themes.js`: cada tema é um objeto da lista
`ULTRON_THEMES`. Copie um dos que existem para o fim da lista e troque:

1. `id` (minúsculas, números e hífen; é o que fica salvo) e `name` (aparece no status da barra e na abertura da Central).
2. `emblem`: o SVG da imagem ao lado do nome (também vira o ícone do botão Tema, o olho da fileira de temas e o da abertura da Central), com `viewBox="0 0 32 32"` (desenho em 32×32, centro em 16,16; o disco dos outros tem raio 15,5). Coloque
   `class="emblem-spin"` no grupo que deve girar (mesma animação e velocidade de
   todos os temas). Use atributos (`fill`, `stroke`...), não `style=""` (o CSP bloqueia),
   e prefixe os `id` internos (`<defs>`) com algo do tema para não colidir.
   Desenhe a arte você mesmo: não embuta imagens de terceiros, o app é distribuído.
3. `bar`: os acentos da barra. A lista completa, com o valor neutro de cada uma,
   está no `:root` de `renderer/styles.css`. Um tema normalmente só traz `--primary`,
   `--secondary`, `--tint` (brilho fraco atrás da imagem), `--name`, `--glow`,
   `--glow-strong`, `--line`, `--focus`, `--ctl-icon`, `--ctl-border`,
   `--ctl-bg-hover`, `--ctl-border-hover`, `--ctl-on-*` (botão ligado),
   `--field-border` e, se quiser, `--core-accent` (o miolo do símbolo da Central; sem ela
   vale a `--secondary`) e `--halo` (o brilho do planeta da Central; sem ela, a `--primary`). Não mude o vidro (`--smoke-*`) nem o texto
   (`--text`, `--muted`): eles são iguais em todos os temas para a barra continuar
   transparente e legível.
4. `panel`: variáveis do Painel e do Cofre (base neutra no `:root` de
   `renderer/dashboard/dashboard.css`): o cabeçalho e o fundo (`--theme-glow`,
   `--theme-glow-strong`, `--theme-name`, `--theme-bg-1`, `--theme-bg-2`, `--theme-line`),
   os oito tons das áreas (`--tone-1` a `--tone-8`: o 1 é a cor principal, o 2 o mais claro, o
   3 o mais fundo), a escala do mapa de calor (`--heat-1` a `--heat-5`, do escuro ao claro) e
   a temperatura (`--cold`, `--warm`, `--hot`; a umidade usa o frio). Varie a claridade, não
   só o matiz, para as áreas se distinguirem.
5. `intro` (opcional): o jeito do tema na abertura da Central. `arms` é quantos braços o
   desenho tem, `fx` a força de cada efeito de 0 a 1 (`flame` chamas, `rays` raios, `ripple`
   ondas, `spiral` espiral) e `spin` como o olho gira (`'whip'` num golpe só, `'evolve'`
   devagar e depois dispara, `'step'` aos trancos, um braço por vez). `eye` diz como o olho é
   desenhado: `'flat'` (padrão, para um tema simples) usa o próprio emblema; `'globe'` é um globo ocular 3D com o
   desenho em relevo e pede `relief` (SVG branco só com o desenho) e, se quiser, `first` (a
   forma de onde ele nasce); `'wheel'` é o leme modelado em 3D, feito para o Dharmachakra.

Não precisa mexer em mais nada no app: a fileira do botão Tema se monta sozinha a partir da
lista. O primeiro tema da lista é o padrão. Para os testes, acrescente as cores do tema em
`ACCENTS` e o nome em `NAMES` (`tests/themes.spec.js`), o tom em `HUES` e o olho em `EYES`
(`tests/intro.spec.js`) e a faixa de matiz em `FAMILY` (`tests/panel.spec.js`).
Depois rode `npm run dist:win` e `npm run test:e2e`.

## Consumo

A barra fica aberta o dia todo, então parada ela quase não gasta: dezenas de MB e a thread da página
dormindo. Até a 0.3.17 o olho girava por dentro do SVG e o brilho era um `filter` animado; a
página se redesenhava a cada quadro do monitor, usava quase um núcleo da CPU e a memória subia
até ~1,2 GB. As regras que mantêm assim (`tests/perf.spec.js` confere):

- **Animação sem fim só com `transform` e `opacity`, e num elemento HTML** (nunca num pedaço
  de dentro de um SVG, nunca `filter`, `box-shadow` ou `background`): a placa de vídeo gira a
  imagem pronta sozinha. Para um brilho que respira, duas sombras prontas trocando de opacidade.
- O olho (`renderer/themes/emblem.css`, usado por todas as janelas): o `theme.js` separa o
  `emblem` em camadas empilhadas, o fundo, a parte `emblem-spin` e o que vem por cima dela.
- O que só uma janela usa só roda com ela aberta (CPU e RAM do Painel, sensores da Central).
- Central: as partículas são desenhadas pela placa de vídeo (`renderer/central/planet.js`,
  WebGL2; sem ele, `drawPlanet2D` faz o mesmo desenho no processador). Em repouso, num monitor
  de 120 Hz ou mais, o HUD desenha um quadro sim, outro não; com voz ou resposta, todos.
  Minimizada ou toda coberta por outra janela ela para de desenhar, mas segue ouvindo.
- Whisper: com o modelo já baixado, `onnx-slim.js` entrega ao ONNX Runtime só o esqueleto do
  arquivo e os pesos vão direto para a placa de vídeo (mesmos pesos, mesma transcrição,
  ~400 MB a menos). Se algo falhar, a Central troca o worker e carrega do jeito normal.

## Central ULTRON
O símbolo no centro da barra (um núcleo com anel de seis arcos), o Ctrl+Alt+U ou
"Abrir Central ULTRON" na bandeja abrem a Central: um HUD holográfico procedural que
cobre a área útil da tela, sobre um véu escuro (a área de trabalho aparece de leve).
Fecha pelo símbolo, pelo X, pelo atalho ou pela tecla Esc; o microfone desliga junto.

- **Abertura** (3 s, nas cores do tema): duas pálpebras se fecham sobre a área de trabalho,
  a linha de luz se abre como o olho do tema girando, ele trava com uma onda de choque e o
  nome ULTRON entra com glitch; aí a câmera mergulha pela pupila, que vira o portal para o
  HUD: os quadros entram dos lados e a areia se junta no planeta. Cada tema tem a sua
  energia: chamas (Sharingan), raios e giro aos trancos (Dharmachakra), galáxia em espiral
  (Mangekyō), ondas (Rinnegan). No Sharingan, no Mangekyō e no Rinnegan o olho é um globo em
  3D, com íris e pupila fundas, córnea e o desenho em relevo, que nasce de uma forma mais
  simples e se transforma na hora em que ele trava: três tomoe viram as lâminas, quatro tomoe
  viram o shuriken, os anéis ganham os seis tomoe (e a íris ondula). No Dharmachakra o leme é uma peça modelada em 3D (laca preta e ouro) que chega
  inclinada, anda um raio por vez e faz sombra na íris. Qualquer tecla ou clique pula; Esc fecha. Com as animações
  do Windows desligadas, a Central só aparece.
- **Núcleo 3D** (WebGL e canvas, tudo em código): o ULTRON como um planeta. Uma esfera de
  1.400 pontos girando em perspectiva, com luz (lado aceso, lado na sombra e borda acesa
  pela atmosfera) e malha fina de meridianos e paralelos; a superfície é empurrada pelos
  graves e ondula quando o ULTRON fala, e uma faixa de varredura percorre as latitudes.
  Em volta, grãos de areia: um cinturão diagonal de 2.400 grãos (os de dentro orbitam mais
  rápido) e uma poeira de 900 grãos rente à superfície; o que passa atrás do planeta some
  atrás dele. Também: brilho do núcleo por dentro, espectro do microfone (80 Hz a 5 kHz)
  nas laterais e régua de 360°. Pensando, tudo acelera.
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
- `renderer/central/`: o HUD (`central.js`), o planeta em WebGL (`planet.js`), o estilo e o
  worker do Whisper (`stt-worker.js`, com `onnx-slim.js`).
- `renderer/central/intro.js` e `intro-worker.js`: a abertura. O desenho é WebGL2 num worker
  próprio (OffscreenCanvas), com o relógio de quadros dele: não engasga enquanto a página
  carrega. Antes de começar ele mede a placa de vídeo e baixa a resolução se precisar. O
  microfone e o Whisper só ligam depois. O roteiro, com os tempos, está no topo do worker.
- `renderer/central/vendor/`: transformers.js e o ONNX Runtime, copiados do `node_modules`
  por `scripts/vendor-stt.js` (roda sozinho no `npm start` e no build; fica fora do git).

Testes: `tests/central.spec.js` usa um microfone falso (uma pergunta gravada pela voz do
Windows) e confere o símbolo, o HUD, o detector de voz, a transcrição e o aviso de chave.
`tests/intro.spec.js` mede os quadros da abertura em cada tema e confere as cores.
`tests/panel.spec.js` preenche o Painel e o Cofre com dados inventados e confere, em cada tema,
que tudo está na família de cor dele e que as áreas se distinguem.
Com `ULTRON_DEV=1` os três rodam direto do código, sem build.

## Atalhos
- Ctrl+Alt+U: abre/fecha a Central ULTRON
- Na Central: Esc fecha (ou corta a fala), M liga/desliga o microfone
- Ícone da bandeja: mostrar/ocultar, Central, Painel, Cofre, iniciar com o Windows, sair

## O vidro
A janela é transparente e o vidro inteiro é desenhado em `renderer/styles.css`
(fumê, reflexo, grão, espessura das bordas). A opacidade do fumê fica em
`--smoke-top` e `--smoke-bottom`: aumente para mais leitura, diminua para ver mais o fundo.
