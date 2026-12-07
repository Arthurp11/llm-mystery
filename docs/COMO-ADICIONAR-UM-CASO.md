# Como adicionar um caso

Um caso novo mexe em três lugares: o **conteúdo** (API), a **lore** (RAG) e o **mapa** (jogo). Nenhuma cena, rota ou caso de uso muda. Assim que é registrado, o caso entra no sorteio.

A decisão por trás desta estrutura está no [ADR 0006](adr/0006-varios-casos-mapa-separado-do-tema.md).

Nos exemplos, o caso novo se chama `death-of-kvasir`. Use o mesmo id (kebab-case) nos três lugares.

## 1. Conteúdo (API)

Crie a pasta `packages/infrastructure/src/content/norse/death-of-kvasir/`, copiando a de `death-of-baldr/` como modelo.

| Arquivo          | O que tem                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `case.ts`        | `MysteryCase.create(...)`: vítima, resumo, suspeitos (personalidade, história de fachada, segredo), pistas (de cenário ou de depoimento) e o culpado.                                       |
| `script.ts`      | O roteiro sem IA, que é o plano B quando o LLM falha: falas genéricas e, por suspeito, as palavras-chave que revelam cada pista (sem acento e em minúsculas).                               |
| `index.ts`       | Exporta um `CaseContent`: `{ mysteryCase, script, spoilers, revealCases }`. Os `spoilers` são os fatos do crime que a lore nunca pode contar (regex).                                       |
| `reveal-eval.ts` | As `revealCases`: perguntas rotuladas para medir o classificador de pistas (`pnpm eval:reveal`). Cada depoimento precisa de um exemplo que o revela, e cada suspeito, de um que deve calar. |

Depois, registre o caso em `content/index.ts`:

```ts
export const ALL_CONTENT: readonly CaseContent[] = [
  deathOfBaldrContent,
  // ...os outros casos
  deathOfKvasirContent,
];
```

Os testes de conteúdo (`cases.test.ts`, `scripted-suspect-dialogue.test.ts`) passam a valer para ele automaticamente. Eles exigem que:

- haja pelo menos 2 pistas apontando o culpado, e 2 de cenário;
- alguma pista aponte um inocente (a pista falsa);
- o roteiro cubra todos os suspeitos, e cada pista de depoimento só saia da boca certa;
- o dataset de revelação só use suspeitos e pistas do caso, com exemplos dos dois lados (revelar e calar);
- o caso possa ser resolvido de ponta a ponta com o roteiro: examinar o cenário, arrancar cada depoimento com a palavra-chave e acusar o culpado (`apps/api/src/routes/investigations.test.ts`).

## 2. Lore (RAG)

As fichas ficam em `content/norse/lore/` e são compartilhadas pelos casos nórdicos. Uma ficha só do caso novo leva `case:` no cabeçalho:

```markdown
---
title: O hidromel da poesia
source: Edda em Prosa, Skáldskaparmál
known_by: fjalar, galar
case: death-of-kvasir
---
```

- `known_by: public` = todos sabem. Senão, só os ids listados.
- Sem `case:`, a ficha vale em qualquer caso: o que Loki sabe sobre Brísingamen vale em Asgard e na casa de Hreidmar.

- Nenhuma ficha, de nenhum caso, pode usar as palavras dos `spoilers` de qualquer caso. Os casos se passam no mesmo mundo e o sorteio pode trazer qualquer um primeiro, então a lore de um não pode entregar a solução de outro (`lore.test.ts`).

Depois de criar ou editar, rode `pnpm ingest` para indexar de novo.

Para medir a busca, acrescente perguntas sobre as fichas novas em `content/norse/lore.retrieval-eval.ts`, dentro de `inCase('death-of-kvasir', [...])`. O `lore.test.ts` confere cada rótulo: o trecho existe, é do caso certo e o suspeito tem permissão para vê-lo.

**Medir com o LLM** (opcional, esquenta o computador; descarregue os modelos depois com `ollama stop`):

- `CASE=death-of-kvasir pnpm --filter @mystery/api eval:reveal`: o classificador acerta quando revelar cada pista?
- `pnpm eval:retrieval`: a busca traz os trechos certos?

## 3. Mapa (jogo)

**Arte nova, se precisar** (em `apps/game/src/themes/norse/`):

- Um suspeito que ainda não existe no elenco ganha uma folha em `sheets.ts` e uma entrada em `characters` (`art.ts`), com o **mesmo id da API**. Se a arte vier de fora, registre a autoria em `CREDITS.md`.
- Um objeto de cena novo entra em `objects` (`art.ts`) com um nome genérico (`hammer`, não `regin-hammer`).

**O mapa**: crie a pasta `apps/game/src/maps/death-of-kvasir/`, copiando `death-of-baldr/`.

- `ground.ts`: o chão em texto, um caractere por tile, com a legenda apontando para os tiles do tema. Para rio, mar, caminho de terra e assoalho, use o nome base (`river`, `sea`, `dirt`, `deck`): as margens e os cantos saem sozinhos (autotile, ver `pixel/autotile.ts`).
- `index.ts`: um `CaseMap` com `caseId`, `themeId`, `place` (o nome que aparece no carregamento), clima e posições (jogador, suspeitos, pistas → objeto, estruturas, luzes).
- Para mostrar o lado de dentro de uma casa (a cena do crime num quarto), use `cutawayRoom` de `maps/norse-pieces.ts`: ele monta as paredes em volta de um assoalho `deck`. Os casos de Hreidmar e de Sigurd são exemplos.

Depois, registre o mapa em `maps/index.ts`:

```ts
export const ALL_CASE_MAPS: readonly CaseMap[] = [deathOfBaldrMap, /* ... */ deathOfKvasirMap];
```

O `maps.test.ts` confere o mapa contra o tema: chão retangular, ninguém dentro de parede ou de estrutura, e tudo que é posicionado existe na arte.

## 4. Conferir

1. `pnpm test`: os testes de conteúdo dos dois lados.
2. `pnpm dev` e abra `http://localhost:5173/?caso=death-of-kvasir` para jogar direto o caso novo, sem depender do sorteio.
3. Se faltar algo no mapa (um suspeito sem posição, uma pista sem objeto), o jogo mostra na abertura o que falta, em vez de abrir um caso impossível.
