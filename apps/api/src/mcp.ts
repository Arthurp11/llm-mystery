import { existsSync } from 'node:fs';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadLoreDocuments, NORSE_LORE } from '@mystery/infrastructure';
import { loadConfig } from './config.js';
import { createContainer } from './container.js';
import { createMcpServer } from './mcp/mcp-server.js';

/**
 * Servidor MCP por STDIO: o cliente (Claude Desktop, MCP Inspector) inicia este
 * processo e troca mensagens JSON-RPC pela entrada e saída padrão.
 *
 * Por isso o STDOUT é sagrado: qualquer `console.log` corromperia o protocolo.
 * Avisos e logs vão para o STDERR (`console.error` / `console.warn`).
 *
 * Mesma configuração da API (.env): LLM + RAG, ou DIALOGUE=scripted sem IA.
 */
const rootEnv = new URL('../../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const config = loadConfig(process.env);
const container = createContainer(config);
const lore = await loadLoreDocuments(NORSE_LORE.dir, NORSE_LORE.prefix);
const server = createMcpServer(container, lore);

await server.connect(new StdioServerTransport());
console.error(
  `[mcp] ragnarok-files pronto (diálogo: ${
    config.DIALOGUE === 'llm' ? `LLM ${config.OLLAMA_MODEL}` : 'roteiro fixo'
  })`,
);

// O cliente fechou a conexão (ou Ctrl+C): libera o banco e sai.
// Pode chegar duas vezes (stdin fecha e depois vem SIGTERM): fecha o banco uma vez só.
let closing = false;
const shutdown = () => {
  if (closing) return;
  closing = true;
  void container.close().finally(() => process.exit(0));
};
process.stdin.on('close', shutdown);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, shutdown);
