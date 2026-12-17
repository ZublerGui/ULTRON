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
Layout da barra: imagem e nome ULTRON na ponta esquerda; os botões **Tema** e **Cofre**
logo antes do campo de comando; o campo no centro exato da barra (em tela estreita
ele encolhe, mas continua no meio); Wallpaper, Painel, CPU, RAM e relógio à direita.

O botão **Tema** mostra o emblema do tema ativo (parado; quem gira é a imagem ao lado
do nome) e abre o seletor: uma fileira de pastilhas, uma por tema, que sai à
esquerda do botão (na altura da barra). Clique no tema para
trocar; Esc, clicar fora ou trocar de janela fecha o seletor. O tema escolhido fica
salvo em `%APPDATA%\ULTRON\prefs.json` (chave `theme`) e volta ao reabrir o app.
Ele vale para a barra inteira e, no Painel e no Cofre, para a imagem, o nome e as
cores do cabeçalho e do brilho de fundo (o corpo deles continua escuro por causa dos gráficos).

A barra é sempre vidro fumê transparente (o wallpaper aparece atrás) com texto branco
e halo escuro, legível sobre fundo claro ou escuro. O tema é só uma pitada de cor: o
nome ULTRON, a imagem e o brilho dela, o fio de luz embaixo, o ícone, a borda, o hover
e o estado ligado dos botões (Tema, Cofre, Wallpaper, Painel), o foco do campo e as
barrinhas de CPU/RAM. Temas que vêm com o app:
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

## Atalhos
- Ctrl+Alt+U: foca o campo de comando
- Ícone da bandeja: mostrar/ocultar, iniciar com o Windows, sair

## Onde ligar o Claude depois
Tudo passa por `brain.js` (função `ask`). Troque o corpo dela pela chamada à API.

## O vidro
A janela é transparente e o vidro inteiro é desenhado em `renderer/styles.css`
(fumê, reflexo, grão, espessura das bordas). A opacidade do fumê fica em
`--smoke-top` e `--smoke-bottom`: aumente para mais leitura, diminua para ver mais o fundo.
