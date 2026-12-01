// Ponto único de integração com o Claude.
// Quando chegar a hora, é só trocar o corpo de ask() por uma chamada à API da Anthropic.
// O resto do app (barra, atalhos, status) não precisa mudar.

async function ask(text) {
  return {
    ok: false,
    message: 'Claude ainda não está conectado'
  };
}

module.exports = { ask };
