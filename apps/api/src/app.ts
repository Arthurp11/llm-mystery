import Fastify, { type FastifyInstance } from 'fastify';
import { GAME_TITLE } from '@mystery/application';
import type { HealthResponse } from '@mystery/contracts';
import { createContainer, type Container } from './container.js';
import { withTrace } from './observability/trace-context.js';
import { investigationRoutes } from './routes/investigations.js';

const API_VERSION = '0.2.0';

/**
 * Cria a aplicação SEM iniciar o servidor.
 * Separar "montar" de "escutar porta" deixa a API testável:
 * nos testes usamos app.inject() sem abrir porta nenhuma.
 *
 * O container é um parâmetro: os testes podem passar um montado com outros adapters.
 */
export function buildApp(container: Container = createContainer()): FastifyInstance {
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test' });

  // Cada pedido roda num trace próprio: as chamadas ao LLM dele saem com o mesmo id.
  app.addHook('onRequest', (_request, _reply, done) => withTrace(done));

  // Todas as rotas ficam sob /api: o mesmo caminho em dev (proxy do Vite)
  // e em produção (jogo e API atrás do mesmo domínio).
  app.register(
    async (api) => {
      api.get('/health', async (): Promise<HealthResponse> => ({
        status: 'ok',
        game: GAME_TITLE,
        version: API_VERSION,
      }));
      await investigationRoutes(api, container);
    },
    { prefix: '/api' },
  );

  // Ao desligar (app.close()), fecha também as conexões do container (ex.: Postgres).
  app.addHook('onClose', () => container.close());

  return app;
}
