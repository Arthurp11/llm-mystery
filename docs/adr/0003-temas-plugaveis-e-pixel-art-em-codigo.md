# ADR 0003: Temas plugáveis e pixel art gerada por código

- **Status:** aceito; a parte 1 foi refinada pelo [ADR 0006](0006-varios-casos-mapa-separado-do-tema.md) (o mapa e as posições saíram do tema) e a parte 2 (pixel art em texto) foi substituída pelo [ADR 0004](0004-arte-com-spritesheets-cc0.md)
- **Data:** 2026-12-05

## Contexto

O jogo começa com a mitologia nórdica, mas deve aceitar outras (egípcia, grega...) sem reescrever as cenas. Também não temos artista nem orçamento para arte, e o repositório é público, então não podemos usar assets com licença incerta.

## Decisão

### 1. Tema como contrato (`Theme`)

Tudo que é visual e específico de uma mitologia fica num objeto que cumpre a interface `Theme`: tiles, mapa, personagens, objetos e posições.

- As cenas só conhecem essa interface.
- O caso (na API) informa o `themeId`, e o jogo escolhe o tema pelo registro.
- Uma mitologia nova é uma pasta nova em `apps/game/src/themes/`, mais uma linha no registro.
- Testes de conteúdo rodam para todo tema registrado: sprites válidos, mapa retangular e ninguém dentro de parede.

### 2. Pixel art definida em texto

- **Sprites:** linhas de caracteres + paleta, convertidos em texturas no boot.
- **Personagens:** a vista de frente da cabeça é desenhada à mão; as de costas e de lado são derivadas.
- **Tiles:** procedurais, com ruído de semente fixa.

## Alternativas consideradas

- **Pacotes CC0** (ex.: Kenney): mais polidos, mas genéricos (não nórdicos) e com arquivos binários no repositório.
- **Arte comprada** (itch.io): bonita, mas a licença pode proibir redistribuir num repositório público.
- **Mapas do editor Tiled:** melhores para mapas grandes. Fica para depois; o contrato `Theme` permite trocar sem mexer nas cenas.

## Consequências

- Arte 100% original, versionada e revisável como código.
- O visual é simples. Para melhorar, basta substituir o conteúdo do tema por spritesheets reais, sem tocar na lógica.
- Trocar a paleta já gera variações, o que barateia temas novos.
