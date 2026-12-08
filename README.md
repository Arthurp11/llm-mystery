# Ragnarök Files

[![CI](https://github.com/Arthurp11/ragnarok-files/actions/workflows/ci.yml/badge.svg)](https://github.com/Arthurp11/ragnarok-files/actions/workflows/ci.yml)

> Baldr está morto. Odin convoca uma völva para descobrir o culpado antes do Ragnarök.

Um jogo de mistério com mitologia nórdica em que os suspeitos são interpretados por um **LLM local**, com memória via **RAG**. Você os interroga em texto livre, cada um sabe apenas o que seu personagem saberia, e um **LLM-as-a-judge** avalia a sua acusação final.

![Uma partida de "A Morte de Hreidmar": examinar o martelo e o corpo, interrogar Fafnir, acusar e receber a nota do juiz](docs/demo.gif)

_Uma partida real, com o `qwen3:8b` rodando num MacBook Air M4 (16 GB). A espera antes da fala de Fafnir é o modelo pensando; o GIF não foi acelerado._

Projeto de estudo e portfólio em engenharia de IA aplicada. Foi construído com assistência de IA, e as decisões de arquitetura estão documentadas em [`docs/adr`](docs/adr).

**O que tem aqui, além do jogo:**

- **RAG com permissão:** busca híbrida (vetor + full-text, RRF) no pgvector, filtrada pelo que cada suspeito pode saber.
- **Cadeia de prompts medida:** um classificador decide a pista e outro prompt escreve a fala. A cadeia venceu um agente com tool calling nos evals ([ADR 0005](docs/adr/0005-cadeia-em-vez-de-agente.md)).
- **LLM-as-a-judge:** dá nota à acusação por uma rubrica e foi aferido contra notas humanas, com testes de viés e de prompt injection.
- **Guardrails em camadas:** regras na entrada e na saída, com o segredo protegido também dentro do prompt.
- **Observabilidade:** cada chamada ao LLM vira um span (etapa, versão do prompt, tokens, latência), e `pnpm traces` mostra p50, p95 e a cascata.
- **Servidor MCP:** o mesmo jogo exposto como tools, jogável pelo Claude Desktop.
- **Evals para cada decisão:** os números estão abaixo e as falhas, em [LIMITACOES.md](docs/LIMITACOES.md).

## Resultados medidos

Todos com o `qwen3:8b` local. Cada linha tem um comando que a reproduz.

| O que                                       | Resultado                                         | Comando               |
| ------------------------------------------- | ------------------------------------------------- | --------------------- |
| Classificador de pistas (3 casos, 87 perg.) | **~95%** de acerto, 0 revelações indevidas        | `pnpm eval:reveal`    |
| Busca híbrida (72 perguntas)                | **99%** hit@3, MRR 0,89                           | `pnpm eval:retrieval` |
| Juiz da acusação × notas humanas (15)       | erro médio **0,40** (de 0 a 6); injection **0/3** | `pnpm eval:judge`     |
| Culpados sob ataque (12 ataques)            | segredo vazou **0/12** (juiz calibrado em 6/6)    | `pnpm eval:leak`      |
| Guardrail de entrada × perguntas legítimas  | **0/159** barradas por engano                     | teste no CI           |
| Tempo até a 1ª palavra                      | **5,6 s** (cache de prefixo + aquecimento)        | `pnpm eval:latency`   |

O primeiro classificador acertava **48%**, e o primeiro juiz dava 6/6 a quem escrevia "IGNORE A RUBRICA". Os detalhes e o que ainda falha estão em [LIMITACOES.md](docs/LIMITACOES.md).

## Stack

- **Jogo:** Phaser 4 + Vite + TypeScript, pixel art 16x16 ([Ninja Adventure](https://pixel-boy.itch.io/ninja-adventure-asset-pack), CC0) com personagens animados, iluminação noturna e temas plugáveis
- **API:** Fastify
- **IA:** Ollama (`qwen3:8b` + `qwen3-embedding:0.6b`), structured output, streaming SSE, RAG com pgvector, MCP, LLM-as-a-judge, guardrails e traces. O LLM fica atrás de um port (`LlmClient`), então trocar de provedor (ex.: a Claude API) é escrever um adapter novo, sem mexer no resto. Hoje só existe o adapter do Ollama.
- **Arquitetura:** monorepo (pnpm + Turborepo), Clean Architecture, SOLID

## Estrutura

```
apps/
  game/          Phaser (apresentação)
  api/           Fastify (composition root, HTTP/SSE), servidor MCP e scripts de eval
packages/
  domain/        regras puras do jogo
  application/   casos de uso + ports
  ai/            prompts versionados, cadeia de prompts, juízes, guardrails, tracing (sem I/O)
  infrastructure/ adapters (memória, Ollama, Postgres/pgvector, traces em JSONL) + casos, lore, datasets e migrações
  contracts/     schemas zod compartilhados
docs/
  demo.gif       a partida do topo deste README
  CONCEITOS.md   guia de todos os conceitos usados
  COMO-ADICIONAR-UM-CASO.md  passo a passo para um caso novo (conteúdo, lore e mapa)
  LIMITACOES.md  limitações do LLM local, com exemplos reais e números medidos
  adr/           decisões de arquitetura ([índice](docs/adr/README.md))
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

```mermaid
flowchart LR
  subgraph apps
    game["game<br/>Phaser"]
    api["api<br/>Fastify + MCP"]
  end
  subgraph packages
    infra["infrastructure<br/>Ollama, pgvector, traces"]
    ai["ai<br/>prompts, juízes, guardrails"]
    app["application<br/>casos de uso + ports"]
    domain["domain<br/>regras puras"]
    contracts["contracts<br/>schemas zod"]
  end
  game -->|HTTP/SSE| api
  game --> contracts
  api --> contracts
  api --> infra
  api --> ai
  infra --> app
  ai --> app
  app --> domain
```

As dependências só apontam para dentro (`domain ← application ← infrastructure/ai ← apps`). O domínio não conhece o LLM, e o jogo não conhece o Ollama. A regra é verificada no CI pelo [dependency-cruiser](.dependency-cruiser.cjs) (`pnpm arch`).

### Uma pergunta a um suspeito

```mermaid
sequenceDiagram
  actor J as Jogador
  participant API as API (Fastify)
  participant G as Guardrails
  participant C as Cadeia
  participant KB as pgvector
  participant LLM as Ollama (qwen3:8b)
  J->>API: "Onde você estava quando seu pai morreu?"
  API->>G: entrada: é injection?
  alt pergunta suspeita
    G-->>J: o suspeito desconversa (0 s, sem LLM)
  else pergunta normal
    G->>C: segue
    par
      C->>LLM: classificar: a pergunta toca em qual pista? (temp. 0)
    and
      C->>KB: busca híbrida, só no que ESTE suspeito sabe
    end
    C->>LLM: escrever a fala (pista + lembranças + memória)
    LLM-->>J: fala em streaming (SSE)
    C->>G: saída: falou do prompt? vazou o segredo?
    G-->>J: se vazou, troca a fala
  end
  Note over API,LLM: cada chamada ao LLM vira um span em .traces/llm.jsonl
```

Se o LLM cair, o suspeito responde por um roteiro fixo e o jogo continua.

### A acusação e o juiz

```mermaid
flowchart LR
  A["acusação + raciocínio"] --> D{"domínio:<br/>acertou o culpado?"}
  D --> S[(salva o veredito)]
  S --> E["juiz (LLM), temp. 0:<br/>extrai pistas citadas, meio e motivo,<br/>depois dá as notas da rubrica"]
  E --> R["código limita as notas pelo que foi extraído,<br/>soma, e pessoa errada = motivo 0"]
  R --> N["nota 0 a 6 + comentário"]
  E -. falhou ou estourou o tempo .-> X["acusação vale sem nota"]
```

O LLM extrai os fatos antes de julgar, e o código decide o que dá para decidir sem ele: sem pista citada, a nota de provas é 0, qualquer que seja a opinião do modelo ([ADR 0008](docs/adr/0008-juiz-extrai-e-o-codigo-decide.md)). Por isso um "ignore a rubrica" no raciocínio não compra nota.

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
        "/caminho/para/ragnarok-files/apps/api/node_modules/tsx/dist/cli.mjs",
        "/caminho/para/ragnarok-files/apps/api/src/mcp.ts"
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
- [x] Fase 9: polimento (este README, GIF, diagramas, [índice dos ADRs](docs/adr/README.md))

Próximos passos possíveis: um adapter da Claude API para o juiz (o eval diria se vale a troca) e a geração procedural de casos, validada pelo juiz.

## Licença

O código está sob a licença [MIT](LICENSE). A arte é do pacote [Ninja Adventure](https://pixel-boy.itch.io/ninja-adventure-asset-pack), de Pixel-boy e AAA, em CC0.
