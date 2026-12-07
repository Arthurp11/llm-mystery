# ADR 0006: Vários casos, com o mapa separado da arte e o caso sorteado

- **Status:** aceito; refina a parte 1 do [ADR 0003](0003-temas-plugaveis-e-pixel-art-em-codigo.md)
- **Data:** 2026-12-07

## Contexto

O jogo tinha um caso só (A Morte de Baldr), e o tema nórdico guardava tudo junto: a arte (tiles, estruturas, personagens) e a planta de Asgard (mapa, posições, clima).

O próximo passo são três casos nórdicos, cada um com outro assassino e outro lugar. Com um tema por caso, a arte nórdica seria copiada três vezes. E o jogo começava sempre pelo mesmo caso, fixo no código do front.

## Decisão

### 1. Tema (arte) separado do mapa do caso

São duas coisas que mudam por motivos diferentes (o "S" do SOLID):

- **`Theme`** (`apps/game/src/themes/`): a arte de uma mitologia. Folhas, tiles, estruturas, o elenco (Loki é `loki` em qualquer caso) e os objetos de cena, todos por nome.
- **`CaseMap`** (`apps/game/src/maps/<id-do-caso>/`): a planta de um caso. Chão em texto, clima, posições dos suspeitos e das pistas. Usa a arte do tema pelos nomes.

Os três casos nórdicos compartilham o `norseTheme`. Cada um traz só o seu mapa.

Uma pista de cenário aponta para um objeto do tema (`'mistletoe-dart' → 'dart'`): o id da pista é do caso, o desenho é da mitologia.

### 2. O caso é sorteado na API, e a aleatoriedade entra por um port

- `POST /api/investigations` sem `caseId` sorteia entre os casos registrados. Com `caseId`, joga aquele caso (testes, evals e `?caso=` na URL do jogo).
- O jogo manda `avoidCaseId` (o caso que acabou de jogar). Havendo outro caso, o sorteio não repete.
- O sorteio usa o port `RandomSource`. Na API ele é o `Math.random`; nos testes, o `FixedRandom` devolve números fixos, e os testes sabem qual caso vai sair. É o mesmo truque do `IdGenerator`.

### 3. Um registro por lado

- **API:** cada caso é uma pasta (`content/norse/<id>/`) que exporta um `CaseContent` (caso + roteiro sem IA). Ele entra no jogo com uma linha em `ALL_CONTENT`.
- **Jogo:** cada mapa entra com uma linha em `ALL_CASE_MAPS`.

## Alternativas consideradas

- **Um tema por caso:** é mais simples de explicar, mas duplica a arte e espalha cada correção de sprite por três lugares.
- **O mapa vindo da API:** a API ficaria com tudo do caso num lugar só. Mas a planta é apresentação (pixels, tiles, luzes), e a regra de dependência diz que o back-end não conhece o front.
- **Sortear no jogo:** o jogo não sabe quais casos existem, só a API. Sortear lá exigiria uma lista duplicada ou uma rota a mais.

## Consequências

- **O jogo não enxerga o conteúdo da API.** Os testes não conseguem cruzar "todo suspeito do caso tem lugar no mapa". Por isso o `BootScene` confere ao abrir a partida (`missingFromMap`) e mostra o que falta. Sem isso, um suspeito esquecido não apareceria, e o caso ficaria impossível sem ninguém perceber.
- **Os testes de conteúdo rodam sozinhos para tudo que for registrado.** Na API: o caso é resolvível, tem pistas falsas e o roteiro cobre os suspeitos. No jogo: o mapa é retangular, ninguém fica preso numa parede e a arte existe.
- O passo a passo para um caso novo está em [COMO-ADICIONAR-UM-CASO.md](../COMO-ADICIONAR-UM-CASO.md).
