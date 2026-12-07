# ADR 0005: Cadeia fixa em vez de agente para os suspeitos

- **Status:** aceito
- **Data:** 2026-12-06

## Contexto

Na Fase 5 implementamos um agente com tool calling (loop ReAct). Ele recebe a pergunta e decide sozinho se consulta a memória (`lembrar`), o que procura, e quando decide a pista (`decidir`). A alternativa é a cadeia da Fase 3/4: o código sempre classifica a pista e sempre busca na memória, e o modelo só escreve a fala.

A pergunta era: dar autonomia ao modelo melhora o jogo?

## Decisão

Os suspeitos continuam com a **cadeia**. O agente fica no código como experimento, com testes e um eval reproduzível (`pnpm eval:agent`).

Medido no mesmo dataset, com o `qwen3:8b`:

| Medida                                   | Cadeia | Agente |
| ---------------------------------------- | ------ | ------ |
| Pista certa (27 perguntas)               | 93%    | 81%    |
| Revelou pista sem dever                  | 0      | 0      |
| Tempo da decisão                         | 2,3 s  | 6,6 s  |
| Trecho certo chega à fala (53 perguntas) | 94%    | 85%    |

Os erros do agente foram de planejamento: não buscar, buscar o assunto errado e resolver mal pronomes. A combinação "agente + busca fixa" chegou a 96% na memória, só 2 casos acima da cadeia, por ~3× o tempo.

## Alternativas consideradas

- **Agente no lugar da cadeia:** pior em acerto e em tempo.
- **Agente + busca fixa:** ganho marginal (perguntas de acompanhamento) por um custo alto de latência num jogo em que cada segundo de espera é sentido.
- **Reescrever só a pergunta de acompanhamento com o LLM** (_query rewriting_) antes da busca fixa: captura o único ganho do agente com uma chamada pequena. Fica como próximo passo para o item 8 de `docs/LIMITACOES.md`.

## Consequências

- O fluxo continua previsível e testável: cada chamada ao modelo tem uma tarefa.
- O port `LlmClient` ganhou `chatWithTools`, e o loop `runAgent` é genérico. Os dois serão reaproveitados quando houver um caminho que o código não consiga prever (ex.: o mestre do jogo gerando casos, ou o servidor MCP da Fase 6).
- Trocar para um modelo maior pode mudar o resultado. Basta rodar `pnpm eval:agent` de novo.
