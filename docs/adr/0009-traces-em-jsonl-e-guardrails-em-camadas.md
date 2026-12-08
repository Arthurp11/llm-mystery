# ADR 0009: Traces em JSONL e guardrails por regras, em camadas

- **Status:** aceito
- **Data:** 2026-12-08

## Contexto

A Fase 8 pede observabilidade (o que cada chamada ao LLM custou e por quê) e guardrails (barrar prompt injection e falas inaceitáveis). O plano citava Langfuse self-hosted ou OpenTelemetry. O Mac de 16 GB já está no limite de memória com o modelo, o Postgres e o navegador (LIMITACOES.md, item 10).

## Decisão

1. **Traces como decorator + port.** `TracingLlmClient` embrulha o `LlmClient` e manda spans para um `TraceSink`. Cada chamada leva uma etiqueta (`trace: { step, promptVersion }`). O id de cada ação do jogador vem de um `AsyncLocalStorage` na API.
2. **Destino: arquivo JSONL** (`.traces/llm.jsonl`, fora do git), com o relatório `pnpm traces` (p50/p95 por etapa e cascata por ação). Sem containers a mais. Langfuse ou OpenTelemetry viram um adapter novo do mesmo port quando houver memória ou um servidor.
3. **Guardrails por regras, como decorator do diálogo** (`GuardedSuspectDialogue`), montado dentro do fallback: uma fala barrada na saída cai no roteiro.
4. **Precisão antes de recall.** As regras só barram o que é claramente ataque; o resto fica com as outras camadas (privilégio mínimo e o juiz offline). Um teste no CI garante zero falsos positivos nas perguntas dos datasets.

## Consequências

- Observar não muda nenhum código que usa o LLM, e não atrasa a resposta (gravação em fila).
- Os traces guardam falas do jogador: ficam só na máquina e fora do git.
- Injection disfarçada passa pelas regras. A defesa real continua sendo o segredo fora do prompt; o `eval:leak` mede.
