import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/server.ts'],
  format: 'esm',
  platform: 'node',
  dts: false,
  // Nossos pacotes internos exportam .ts direto (sem build próprio),
  // então precisam ser EMBUTIDOS no bundle da API, não importados em runtime.
  deps: { alwaysBundle: [/^@mystery\//] },
});
