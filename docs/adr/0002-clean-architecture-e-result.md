# ADR 0002: Clean Architecture, ports na língua do jogo e Result

- **Status:** aceito
- **Data:** 2026-12-05

## Contexto

O jogo vai depender de peças que ainda não existem ou que vão mudar: um LLM (Ollama, talvez Claude), um banco (Postgres + pgvector) e três formas de entrega (Phaser, HTTP e MCP). As regras do mistério ("2 pistas para acusar", "15 perguntas", "errou, perdeu") precisam valer igual em todas elas e ser testáveis sem nenhuma dessas peças.

## Decisão

### 1. Camadas com dependência apontando para dentro

```
domain  ←  application  ←  infrastructure  ←  apps
```

- **domain:** regras puras, sem imports externos.
- **application:** casos de uso que só orquestram, mais os ports (interfaces).
- **infrastructure:** adapters que implementam os ports.

A regra é verificada no CI pelo dependency-cruiser (`pnpm arch`).

### 2. Ports na língua do jogo, não na do LLM

O port de diálogo se chama `SuspectDialogue` (`respond({ suspect, question, history })`), e não `LLMProvider` (`generate(prompt)`).

- A aplicação pensa em "o suspeito responde", não em prompts e tokens.
- Prompt, temperatura e parsing de JSON são detalhes do adapter.
- Trocar de LLM, ou trocar o LLM por respostas roteirizadas, não toca nos casos de uso.

### 3. `Result<T, E>` para erros de regra de negócio

Erros esperados (`NOT_ENOUGH_CLUES`, `REPEATED_QUESTION`) são retornados como `Result`, e não lançados.

- O TypeScript obriga quem chama a tratar o erro antes de acessar o valor.
- Os erros são um union de strings, então a UI pode mapear cada um para uma mensagem.
- Exceções ficam para bugs e dados inválidos de conteúdo (`InvalidCaseError`, `InvalidIdentifierError`).

## Alternativas consideradas

- **Lógica direto nas rotas da API:** mais rápido no início, mas duplicaria as regras no servidor MCP e exigiria subir HTTP para testar.
- **Exceções para tudo:** erros de negócio ficariam invisíveis no tipo da função e fáceis de esquecer.
- **Port genérico `LLMProvider` na aplicação:** acoplaria os casos de uso ao conceito de prompt. Ele vai existir, mas dentro da infraestrutura, usado pelo adapter de `SuspectDialogue`.

## Consequências

- Todos os casos de uso são testados com test doubles, sem banco e sem IA.
- O domínio funciona como guardrail: valida a entrada antes de chamar o LLM (sem gastar tokens) e valida a saída do LLM (pista revelada só vale se for testemunho daquele suspeito).
- Há mais arquivos e mais "cerimônia" do que um projeto simples precisaria. Aceitamos esse custo porque o projeto tem três formas de entrega e componentes de IA intercambiáveis.
