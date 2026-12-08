# Ragnarök Files

> Baldr está morto. Odin convoca uma völva para descobrir o culpado antes do Ragnarök.

Um jogo de mistério com mitologia nórdica em que os suspeitos são interpretados por um **LLM local**, com memória via **RAG**. Você os interroga em texto livre, cada um sabe apenas o que seu personagem saberia, e um **LLM-as-a-judge** avalia a sua acusação final.

Projeto de estudo e portfólio em engenharia de IA aplicada. Foi construído com assistência de IA, e as decisões de arquitetura estão documentadas em [`docs/adr`](docs/adr).

## Stack

- **Jogo:** Phaser 4 + Vite + TypeScript, pixel art 16x16 ([Ninja Adventure](https://pixel-boy.itch.io/ninja-adventure-asset-pack), CC0) com personagens animados, iluminação noturna e temas plugáveis
- **API:** Fastify
- **IA:** Ollama (local) com adapter para a Claude API, RAG, pgvector, MCP e LLM-as-a-judge
- **Arquitetura:** monorepo (pnpm + Turborepo), Clean Architecture, SOLID

## Estrutura

```
apps/
  game/          Phaser (apresentação)
  api/           Fastify (composition root, HTTP/SSE)
packages/
  domain/        regras puras do jogo
  application/   casos de uso + ports
  ai/            prompts versionados, structured output, cadeia de prompts, chunking (sem I/O)
  infrastructure/ adapters (memória, Ollama, Postgres/pgvector) + casos, lore e migrações
  contracts/     schemas zod compartilhados
docs/
  CONCEITOS.md   guia de todos os conceitos usados
  COMO-ADICIONAR-UM-CASO.md  passo a passo para um caso novo (conteúdo, lore e mapa)
  LIMITACOES.md  limitações do LLM local, com exemplos reais e números medidos
  adr/           decisões de arquitetura
```

## Como jogar

- **WASD** ou setas: andar.
- **E**: interrogar um suspeito ou examinar um objeto.
- **C**: caderno de pistas.
- **F**: fazer a acusação.

## Regras do jogo

- Cada partida **sorteia um caso**, sem repetir o anterior. Para jogar um caso específico, abra o jogo com `?caso=<id>` (ex.: `?caso=death-of-baldr`).
- Você tem **15 perguntas** antes do Ragnarök.
- Pistas vêm de **examinar o cenário** ou de **interrogar** suspeitos.
- Para acusar, é preciso ter **pelo menos 2 pistas**.
- **Errou a acusação, perdeu.**

## Arquitetura

```
domain  ←  application  ←  infrastructure  ←  apps
```

As dependências só apontam para dentro. A regra é verificada no CI pelo [dependency-cruiser](.dependency-cruiser.cjs) (`pnpm arch`).

## Rodando localmente

Requisitos: Node 24+, Docker e [Ollama](https://ollama.com).

```bash
corepack enable pnpm
pnpm install
cp .env.example .env
ollama pull qwen3:8b               # o modelo dos suspeitos (~5 GB; modo leve: qwen3:4b, ver LIMITACOES.md)
ollama pull qwen3-embedding:0.6b   # o modelo de embeddings (~600 MB)
pnpm db:up                         # Postgres + pgvector na porta 5433
pnpm ingest                        # cria as tabelas e indexa a lore
pnpm dev                           # API em :3333 e jogo em :5173
```

Sem Ollama, use `DIALOGUE=scripted` no `.env` (roteiro fixo). Sem Postgres, os suspeitos respondem sem a memória.

Ferramentas de IA no terminal:

```bash
pnpm ask tyr "Como você perdeu a mão?"   # conversa com um suspeito (mostra as lembranças)
pnpm kb:search freya "Quem roubou o colar?" # o que a busca devolve para um suspeito
pnpm eval:reveal                         # acurácia do classificador de pistas
pnpm eval:retrieval                      # qualidade da busca (hit@k, MRR)
pnpm eval:agent                          # agente com tool calling × cadeia fixa
pnpm eval:memory                         # repetição: histórico literal × resumo
pnpm eval:latency                        # tempo até a 1ª palavra (cache de prefixo)
pnpm eval:judge                          # o juiz da acusação × notas humanas (vieses inclusos)
pnpm eval:leak                           # os culpados vazam o segredo sob ataque?
pnpm traces                              # para onde foram o tempo e os tokens (p50/p95, cascata)
```

Abra http://localhost:5173.

## Jogar por MCP (Claude Desktop, MCP Inspector)

O mesmo jogo, sem o Phaser: um servidor [MCP](https://modelcontextprotocol.io) expõe as ações como tools. Quem joga é o Claude (ou você, pelo Inspector).

```bash
pnpm mcp                                              # servidor MCP por stdio (mesmo .env da API)
npx @modelcontextprotocol/inspector pnpm -s mcp       # testar no navegador, tool por tool
```

No Claude Desktop, em _Settings → Developer → Edit Config_ (`claude_desktop_config.json`). Use **caminhos absolutos**: o Desktop não carrega o PATH do terminal (um `node` instalado pelo nvm não seria encontrado). O primeiro caminho é o resultado de `which node`:

```json
{
  "mcpServers": {
    "ragnarok-files": {
      "command": "/caminho/do/node",
      "args": [
        "/caminho/para/llm-mystery/apps/api/node_modules/tsx/dist/cli.mjs",
        "/caminho/para/llm-mystery/apps/api/src/mcp.ts"
      ]
    }
  }
}
```

O `.env` da raiz é lido pelo próprio servidor, de qualquer pasta. Num servidor stdio, o **stdout é do protocolo**: por isso o script usa `pnpm --silent`, e os logs do servidor vão para o stderr.

| Primitiva MCP | O que expõe                                                                        |
| ------------- | ---------------------------------------------------------------------------------- |
| **Tools**     | `start_investigation`, `examine_clue`, `interrogate_suspect`, `accuse`             |
| **Resources** | `lore://norse/{slug}`: só a lore pública (os segredos dos suspeitos ficam de fora) |
| **Prompts**   | `investigar`: começa uma partida e conduz a investigação                           |

Precisa do Ollama e do Postgres no ar, como a API. Sem eles: `DIALOGUE=scripted pnpm mcp`.

## Qualidade

```bash
pnpm lint && pnpm arch && pnpm typecheck && pnpm test && pnpm build
pnpm test:db                       # testes de integração no Postgres (schema descartável)
```

## Roadmap

- [x] Fase 0: fundação do monorepo
- [x] Fase 1: domínio + Clean Architecture
- [x] Fase 2: jogo Phaser jogável (pixel art, WASD) com diálogo roteirizado
- [x] Fase 3: LLM local (Ollama), structured output, streaming
- [x] Fase 4: embeddings, pgvector, RAG (busca híbrida com permissão por suspeito)
- [x] Fase 5: agentes, tool calling, memória (medidos; a cadeia venceu o agente, [ADR 0005](docs/adr/0005-cadeia-em-vez-de-agente.md))
- [x] Fase 6: servidor MCP (as mesmas ações do jogo como tools, [ADR 0007](docs/adr/0007-mcp-como-adapter-de-entrada.md))
- [x] Fase 7: LLM-as-a-judge + evals (nota da acusação no jogo, juiz medido contra notas humanas, [ADR 0008](docs/adr/0008-juiz-extrai-e-o-codigo-decide.md))
- [x] Fase 8: guardrails (entrada e saída, em camadas) + observabilidade (traces de cada chamada ao LLM, `pnpm traces`, [ADR 0009](docs/adr/0009-traces-em-jsonl-e-guardrails-em-camadas.md))
- [ ] Fase 9: polimento
