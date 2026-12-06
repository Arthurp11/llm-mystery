# ADR 0004: Arte com o pacote CC0 "Ninja Adventure"

- **Status:** aceito (substitui a parte 2 do [ADR 0003](0003-temas-plugaveis-e-pixel-art-em-codigo.md))
- **Data:** 2026-12-05

## Contexto

A pixel art gerada por código foi testada em duas versões e ficou simples demais. Em seguida testamos os pacotes Tiny Town e Tiny Dungeon da Kenney. Eles são coesos, mas minimalistas, e os personagens têm um quadro só, sem animação. Num portfólio, o visual é a primeira impressão.

## Decisão

Usamos o **Ninja Adventure Asset Pack** (Pixel-boy e AAA), licença **CC0**.

- **Por que ele:** tem tiles detalhados, inclusive de neve, e personagens com caminhada nas 4 direções e retrato.
- **Como evitamos a cara de "ninja":** escolhemos só peças que funcionam em Asgard no inverno:
  - neve, pinheiros nevados e um carvalho sem folhas;
  - um salão de madeira com telhado em "A";
  - tendas, fogueira, espeto de carne e lampiões;
  - como elenco, um elmo com chifres (Tyr), um cavaleiro (Heimdall) e um ruivo (Loki).
- **Coerência com a história:** cada sprite precisa bater com o texto do caso.
  - Loki é o único ruivo, porque há uma pista de fios ruivos.
  - Höðr, o deus cego, tem os olhos fechados no retrato.
  - A pista dos fios ruivos é um galho, ao lado de um carvalho com o toco cortado.
  - A pista do posto vazio é o próprio chifre Gjallarhorn.
- **Peças que o pacote não tem:** o galho com fios ruivos e o Gjallarhorn foram feitos para o jogo no mesmo estilo e com a mesma paleta. Ficam em `public/assets/custom/`. A Bifröst de arco-íris e o céu estrelado são pintados por código.
- **Só o necessário vai para o repositório:** copiamos apenas os arquivos usados (cerca de 300 KB) para `public/assets/ninja-adventure/`, junto com a licença. O pacote inteiro tem 112 MB.
- **Contrato `Theme`:** ganhou recursos novos e as cenas continuam genéricas.
  - **Estruturas:** recortes de vários tiles (árvore 2x2, salão 4x5) com y-sort e área sólida (`footprint`).
  - **Animações:** fogo e bandeiras, tirados das folhas.
  - **Personagens:** caminhada em 4 direções e retrato no diálogo.

## Alternativas consideradas

- **Arte em código:** ficou feia (ADR 0003).
- **Kenney Tiny Town/Dungeon (CC0):** minimalista e sem animação de personagens.
- **Pacotes vikings pagos (itch.io):** as licenças costumam proibir publicar as imagens num repositório aberto.
- **LPC (CC-BY-SA, 32x32):** muito flexível, mas exigiria mudar o tamanho do tile e montar cada personagem num gerador.
- **Desenhar à mão (Aseprite):** arte 100% própria, mas lenta. Continua possível no futuro, sem mudar a lógica.

## Consequências

- O visual fica muito mais rico, com animação de verdade.
- Os testes de conteúdo verificam, para todo tema:
  - que todo quadro referenciado existe na folha e que todo recorte de estrutura cabe nela;
  - que todo personagem tem caminhada em 4 direções;
  - que nenhum suspeito ou pista ficou dentro de uma área sólida, onde o jogador não alcançaria.
- O repositório passa a ter cerca de 30 PNGs pequenos.
