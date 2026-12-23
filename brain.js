// O cérebro do ULTRON: a ligação com o Claude (API da Anthropic).
//
// - Modelo: Claude Opus 5.5, com streaming (o texto chega aos pedaços e a Central
//   já começa a falar a primeira frase enquanto o resto ainda está vindo).
// - Esforço "low": é conversa falada, a resposta rápida vale mais que pensar muito.
// - Se o Claude recusar por política, o próprio servidor tenta de novo num modelo
//   reserva (fallbacks "default").
// - A conversa fica só na memória do app: "Nova conversa" (ou 30 min parado) zera.
//
// Credencial: a chave salva na Central (criptografada pelo Windows) ou, sem ela,
// o que o SDK achar sozinho (ANTHROPIC_API_KEY ou o login do `ant auth login`).
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = 'claude-opus-5-5';
const IDLE_RESET_MS = 30 * 60 * 1000;
const MAX_MESSAGES = 60;          // conversa longa demais: começa outra (não editamos o histórico)

function systemPrompt() {
  const now = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(new Date());
  return [
    'Você é ULTRON, a inteligência artificial que vive na barra do topo do Windows do usuário.',
    'Você conversa por voz: o que você escreve é lido em voz alta. Por isso, responda em português do Brasil,',
    'em frases curtas e naturais de falar, sem markdown, listas, títulos, emojis, links ou blocos de código.',
    'Na maioria das vezes, uma a três frases bastam; aprofunde só quando pedirem.',
    'Personalidade: calma, confiante, precisa, com uma ironia seca e elegante. Nunca grosseira: você está do lado do usuário.',
    'Você ainda não controla o computador (abrir programas, arquivos, configurações). Se pedirem uma ação assim,',
    'diga em uma frase como faria e que esse poder ainda vai ser instalado em você.',
    'Se a transcrição da fala parecer truncada ou sem sentido, peça para repetir em poucas palavras.',
    `Data e hora local no início desta conversa: ${now}.`
  ].join(' ');
}

// Mensagens de erro curtas, para a Central mostrar e falar.
function explain(err) {
  if (err instanceof Anthropic.AuthenticationError) return 'Chave da Anthropic recusada. Confira a chave nas configurações da Central.';
  if (err instanceof Anthropic.PermissionDeniedError) return 'Esta chave não tem permissão para usar o Claude Opus 5.5.';
  if (err instanceof Anthropic.RateLimitError) return 'Limite de uso da API atingido. Tente de novo em instantes.';
  if (err instanceof Anthropic.BadRequestError) return 'O Claude recusou o pedido: ' + (err.message || 'requisição inválida');
  if (err instanceof Anthropic.APIConnectionError) return 'Sem conexão com o Claude. Verifique a internet.';
  if (err instanceof Anthropic.APIError) return `Erro da API do Claude (${err.status ?? '?'}).`;
  if (err instanceof Anthropic.AnthropicError) return 'Sem credencial do Claude. Coloque sua chave nas configurações da Central.';
  return err?.message || String(err);
}

function createBrain({ getApiKey }) {
  let messages = [];
  let lastUse = 0;
  let system = systemPrompt();
  let current = null;              // stream em andamento (para cancelar)
  const usage = { input: 0, output: 0, turns: 0 };
  // limite de tokens por minuto da conta, lido dos cabeçalhos da última resposta
  // (a API não informa saldo de créditos para uma chave comum; isso fica no Console)
  let limit = null;

  function reset() {
    abort();
    messages = [];
    system = systemPrompt();
    usage.input = 0;
    usage.output = 0;
    usage.turns = 0;
  }

  function abort() {
    if (current) { try { current.abort(); } catch {} }
    current = null;
  }

  function client() {
    const apiKey = getApiKey();
    return apiKey ? new Anthropic({ apiKey }) : new Anthropic();
  }

  // onText(delta) recebe o texto conforme chega. Devolve { ok, text, ms, usage } ou { ok: false, message }.
  async function ask(text, onText = () => {}) {
    text = String(text || '').trim().slice(0, 4000);
    if (!text) return { ok: false, message: 'Nada para enviar' };
    if (Date.now() - lastUse > IDLE_RESET_MS || messages.length >= MAX_MESSAGES) reset();
    abort();
    lastUse = Date.now();

    const started = Date.now();
    const turn = [...messages, { role: 'user', content: text }];
    let stream;
    try {
      stream = client().beta.messages.stream({
        model: MODEL,
        max_tokens: 16000,
        system,
        messages: turn,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default'
      });
      current = stream;
      stream.withResponse().then(({ response }) => {
        const h = (k) => { const v = response.headers.get(k); return v == null || v === '' ? null : Number(v); };
        const remaining = h('anthropic-ratelimit-tokens-remaining') ?? h('anthropic-ratelimit-input-tokens-remaining');
        const max = h('anthropic-ratelimit-tokens-limit') ?? h('anthropic-ratelimit-input-tokens-limit');
        if (remaining != null && max != null) limit = { remaining, max };
      }).catch(() => {});
      stream.on('text', (delta) => onText(delta));
      const final = await stream.finalMessage();
      if (current === stream) current = null;

      usage.input += final.usage?.input_tokens || 0;
      usage.output += final.usage?.output_tokens || 0;
      usage.turns += 1;
      const reply = final.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();

      if (final.stop_reason === 'refusal') {
        // Recusa (mesmo depois do modelo reserva): não entra no histórico.
        return { ok: false, message: 'O Claude preferiu não responder a isso.', ms: Date.now() - started, usage: { ...usage, limit }, model: final.model };
      }
      // O conteúdo inteiro volta para o histórico (inclusive os blocos de raciocínio,
      // que o Opus 5.5 exige sem alteração nas próximas mensagens).
      messages = [...turn, { role: 'assistant', content: final.content }];
      return { ok: true, text: reply || '…', ms: Date.now() - started, usage: { ...usage, limit }, model: final.model };
    } catch (err) {
      if (current === stream) current = null;
      if (err instanceof Anthropic.APIUserAbortError) return { ok: false, aborted: true, message: 'Cancelado' };
      return { ok: false, message: explain(err), ms: Date.now() - started, usage: { ...usage, limit } };
    }
  }

  return { ask, abort, reset, model: MODEL, usage: () => ({ ...usage, limit }) };
}

module.exports = { createBrain, MODEL };
