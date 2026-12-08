# Decisões de arquitetura (ADRs)

Cada ADR registra uma decisão: o contexto, as opções consideradas, o que foi escolhido e o custo da escolha. Quando uma decisão muda, o ADR antigo não é apagado; ele ganha um status apontando para o novo.

| ADR                                                     | Decisão                                                     | Status                                        |
| ------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------- |
| [0001](0001-monorepo-pnpm-turborepo.md)                 | Monorepo com pnpm workspaces e Turborepo                    | aceito                                        |
| [0002](0002-clean-architecture-e-result.md)             | Clean Architecture, ports na língua do jogo e `Result`      | aceito                                        |
| [0003](0003-temas-plugaveis-e-pixel-art-em-codigo.md)   | Temas plugáveis e pixel art gerada por código               | parte 1 refinada pelo 0006; parte 2 pelo 0004 |
| [0004](0004-arte-com-spritesheets-cc0.md)               | Arte com o pacote CC0 "Ninja Adventure"                     | aceito                                        |
| [0005](0005-cadeia-em-vez-de-agente.md)                 | Cadeia fixa de prompts em vez de agente (medido nos evals)  | aceito                                        |
| [0006](0006-varios-casos-mapa-separado-do-tema.md)      | Vários casos, com o mapa separado da arte e o caso sorteado | aceito                                        |
| [0007](0007-mcp-como-adapter-de-entrada.md)             | Servidor MCP como mais um adapter de entrada da API         | aceito                                        |
| [0008](0008-juiz-extrai-e-o-codigo-decide.md)           | LLM-as-a-judge: o juiz extrai, o código decide              | aceito                                        |
| [0009](0009-traces-em-jsonl-e-guardrails-em-camadas.md) | Traces em JSONL e guardrails por regras, em camadas         | aceito                                        |

Para um ADR novo, copie a estrutura de um existente (Status, Data, Contexto, Decisão, Alternativas consideradas, Consequências) e use o próximo número.
