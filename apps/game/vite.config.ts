import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => {
  // Lê o mesmo .env da raiz que a API usa, para o proxy apontar para a porta certa.
  const env = loadEnv(mode, repoRoot, '');
  const apiPort = env.API_PORT || '3333';

  return {
    build: {
      // O Phaser sozinho tem ~1,4 MB. Para uma engine de jogos isso é esperado;
      // sobe o limite do aviso em vez de esconder um problema real.
      chunkSizeWarningLimit: 1600,
    },
    server: {
      port: 5173,
      // Em dev, /api/* vai para o Fastify (mesma origem, sem CORS).
      // A API já registra as rotas com o prefixo /api, então não há rewrite.
      proxy: {
        '/api': { target: `http://127.0.0.1:${apiPort}` },
      },
    },
  };
});
