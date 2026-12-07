# ADR 0007: Servidor MCP como mais um adapter de entrada da API

- **Status:** aceito
- **Data:** 2026-12-07

## Contexto

A Fase 6 expõe o jogo por MCP, para jogar pelo Claude Desktop ou pelo MCP Inspector. O plano original previa um app separado (`apps/mcp-server`). As ações são as mesmas do jogo: começar, examinar, interrogar, acusar.

## Decisão

O servidor MCP mora **dentro de `apps/api`**, como um segundo ponto de entrada (`src/mcp.ts`, `pnpm mcp`), ao lado do HTTP (`src/server.ts`).

- **Reaproveita o composition root** (`createContainer`) e a mesma configuração (`.env`): LLM, RAG e roteiro como plano B funcionam igual. Um app separado duplicaria essa montagem ou obrigaria a movê-la para um pacote.
- **Chama os casos de uso direto**, não a API HTTP. HTTP e MCP são dois _driving adapters_ da mesma aplicação; nenhum tem regra de jogo.
- **Transporte stdio**: o host inicia o processo. Não precisa de porta, nem de autenticação, e cada host tem as suas próprias partidas (em memória).
- **Privilégio mínimo**: as tools devolvem só o que o jogador veria; os resources expõem só a lore com `known_by: public`. Os segredos dos suspeitos continuam acessíveis só pelo RAG filtrado.
- **Erros do jogo são resultados** (`isError: true` com o código e uma dica), não exceções: o modelo que joga lê a dica e se corrige.

## Consequências

- Um processo a mais por host, mas sem código duplicado. Se um dia o MCP precisar de deploy próprio (HTTP/SSE remoto), basta outro ponto de entrada com o mesmo `createMcpServer`.
- Partidas do MCP e do jogo no navegador são independentes (cada processo tem o seu repositório em memória).
- **Limitação conhecida:** os três casos seguem os mitos. Um modelo que conhece a Edda (como o Claude) pode "adivinhar" o culpado sem investigar. O prompt `investigar` pede para decidir pelas pistas, mas isso é pedido, não garantia. Casos com reviravoltas (ou gerados, na Fase 9) resolvem isso de verdade.
