// Testes E2E do executável gerado (dist/). Rode depois de `npm run dist:win`.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  workers: 1,
  reporter: 'list'
});
