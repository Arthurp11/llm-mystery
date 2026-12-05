# ADR 0001: Monorepo com pnpm workspaces e Turborepo

- **Status:** aceito
- **Data:** 2026-12-05

## Contexto

O projeto tem um jogo (Phaser), uma API (Fastify) e, mais adiante, um servidor MCP. Todos compartilham regras de domínio e contratos de dados. Com repositórios separados, os tipos ficariam duplicados e sairiam de sincronia.

## Decisão

- Um monorepo com **pnpm workspaces**, separado em `apps/*` (entregáveis) e `packages/*` (bibliotecas internas).
- **Turborepo** para orquestrar `build`, `typecheck` e `test`, com cache.
- Os pacotes internos exportam o código-fonte `.ts` direto (padrão _internal packages_), sem etapa de build própria:
  - o Vite compila o front;
  - o `tsdown` embute os pacotes no bundle da API.
- O TypeScript fica fixado na 6.0, porque o typescript-eslint ainda não suporta o TypeScript 7 (compilador nativo).

## Alternativas consideradas

- **Nx:** mais completo, mas com curva de aprendizado e "mágica" maiores do que o projeto precisa.
- **Next.js:** é um framework web, não uma ferramenta de monorepo. O Phaser roda só no cliente, o que conflita com o SSR. Uma API separada deixa as camadas da Clean Architecture mais visíveis.
- **Pacotes com build próprio (`dist/`) e project references:** são mais lentos para iterar. Desnecessário enquanto nenhum pacote é publicado no npm.

## Consequências

- Uma mudança em `@mystery/contracts` quebra o jogo e a API juntos no `typecheck`, que é o comportamento desejado.
- Cada pacote novo precisa de um `package.json` com `exports` apontando para `src/index.ts`.
