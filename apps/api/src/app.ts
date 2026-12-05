import Fastify, { type FastifyInstance } from 'fastify';
import { GAME_TITLE } from '@mystery/application';
import type { HealthResponse } from '@mystery/contracts';

const API_VERSION = '0.1.0';

/**
 * Cria a aplicação SEM iniciar o servidor.
 * Separar "montar" de "escutar porta" deixa a API testável:
 * nos testes usamos app.inject() sem abrir porta nenhuma.
 */
export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test' });

  // Todas as rotas ficam sob /api: o mesmo caminho em dev (proxy do Vite)
  // e em produção (jogo e API atrás do mesmo domínio).
  app.register(
    async (api) => {
      api.get('/health', async (): Promise<HealthResponse> => ({
        status: 'ok',
        game: GAME_TITLE,
        version: API_VERSION,
      }));
    },
    { prefix: '/api' },
  );

  return app;
}
