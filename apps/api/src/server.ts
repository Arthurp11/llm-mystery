import { existsSync } from 'node:fs';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createContainer } from './container.js';

// Carrega o .env da raiz do monorepo, se existir (nativo do Node, sem dotenv).
// src/server.ts e dist/server.mjs estão na mesma profundidade: 3 níveis abaixo da raiz.
const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const config = loadConfig(process.env);
const app = buildApp(createContainer(config));
app.log.info(
  config.DIALOGUE === 'llm'
    ? `Diálogo: LLM ${config.OLLAMA_MODEL} em ${config.OLLAMA_BASE_URL} (roteiro como plano B)` +
        (config.RAG === 'on'
          ? ` | memória: ${config.EMBEDDING_MODEL} + Postgres`
          : ' | sem memória')
    : 'Diálogo: roteiro fixo (sem IA)',
);

// Ctrl+C ou reinício do `tsx watch`: fecha o servidor e as conexões com calma.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().finally(() => process.exit(0));
  });
}

app.listen({ port: config.API_PORT, host: config.API_HOST }).catch((err: unknown) => {
  app.log.error(err);
  process.exit(1);
});
