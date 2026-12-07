/** Posição no mapa, em TILES (não em pixels). Pode ser fracionária (ex.: 21.5 = entre dois tiles). */
export interface TilePoint {
  readonly x: number;
  readonly y: number;
}

/** Retângulo em TILES, relativo ao canto superior esquerdo de uma estrutura. */
export interface TileRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Uma folha de sprites (spritesheet): uma imagem PNG com quadros do mesmo
 * tamanho lado a lado. Os quadros são numerados da esquerda para a direita,
 * linha por linha, começando em 0.
 */
export interface SpriteSheet {
  /** Caminho da imagem, relativo à pasta `public/`. */
  readonly url: string;
  /** Tamanho de cada quadro, em pixels. Padrão: 16x16 (o tamanho do tile). */
  readonly frameWidth?: number;
  readonly frameHeight?: number;
  /** Grade de quadros da folha (largura e altura da imagem divididas pelo quadro). */
  readonly columns: number;
  readonly rows: number;
}

/** Referência a UM quadro de uma folha. */
export interface SheetFrame {
  readonly sheet: string;
  readonly frame: number;
}

/** Desenha detalhes procedurais num tile 16x16 a partir de (ox, oy). */
export type TilePainter = (
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  random: () => number,
) => void;

export interface TileDefinition {
  /** Cor de fundo opcional (ex.: o céu sob a Bifröst), pintada antes de tudo. */
  readonly fill?: string;
  /** Detalhes procedurais opcionais (ex.: estrelas), pintados sobre o `fill`. */
  readonly paint?: TilePainter;
  /** Quadros empilhados de baixo para cima (ex.: neve e, por cima, um tufo de capim). */
  readonly layers: readonly SheetFrame[];
  /** O jogador colide com este tile? */
  readonly solid: boolean;
}

/**
 * ESTRUTURA: um desenho maior que um tile (árvore 2x2, tenda 3x3, salão 4x5),
 * recortado de uma folha de quadros 16x16. Vira uma imagem só, com y-sort
 * (o jogador passa atrás da copa da árvore e na frente do tronco).
 */
export interface Structure {
  readonly sheet: string;
  /** Quadro do canto superior esquerdo. */
  readonly frame: number;
  /** Tamanho em tiles. */
  readonly width: number;
  readonly height: number;
  /** Parte que bloqueia o jogador (ex.: só o tronco). Sem `footprint` = atravessável. */
  readonly footprint?: TileRect;
  /** Fica rente ao chão (ex.: uma pele estendida): sempre atrás dos personagens. */
  readonly flat?: boolean;
}

/** Animação em loop tirada de uma folha (fogo, bandeira). */
export interface Animation {
  readonly sheet: string;
  readonly frames: readonly number[];
  readonly frameRate: number;
}

/**
 * Arte de um personagem. A folha `walk` segue o padrão do pacote:
 * 4 colunas = direções (baixo, cima, esquerda, direita) e
 * 4 linhas = quadros da caminhada (a 1ª linha também é o "parado").
 */
export interface CharacterArt {
  readonly walk: string;
  /** Retrato para a caixa de diálogo (caminho relativo a `public/`). */
  readonly portrait?: string;
  /** Quadro "caído", para personagens deitados (ex.: o corpo de Baldr). */
  readonly fallen?: SheetFrame;
}

/** Luz quente que "fura" a escuridão da noite (desenhada com blend aditivo). */
export interface LightSource {
  readonly color: number;
  /** Raio em pixels. */
  readonly radius: number;
}

/**
 * AUTOTILE: o mapa diz só "rio" ou "terra", e as BORDAS saem sozinhas.
 *
 * Para cada célula, olhamos os 4 vizinhos (norte, leste, sul, oeste): onde o
 * vizinho é outra coisa, entra a peça com a margem daquele lado. É o mesmo
 * princípio dos editores de mapa (Tiled, RPG Maker), na versão mais simples.
 * Todos os nomes são de tiles do tema; o nome base (a chave) é o "miolo".
 */
export interface AutoTile {
  /** Peça para cada lado (ou canto) que encosta em outra coisa. */
  readonly edges: {
    readonly n: string;
    readonly e: string;
    readonly s: string;
    readonly w: string;
    readonly ne: string;
    readonly nw: string;
    readonly se: string;
    readonly sw: string;
  };
  /**
   * Faixas de 1 tile de largura (rio estreito, trilha). Sem elas, uma faixa
   * fica com o miolo (as bordas dos dois lados não cabem numa peça só).
   */
  readonly strips?: {
    /** Oeste, meio e leste de uma faixa deitada. */
    readonly horizontal: readonly [string, string, string];
    /** Norte, meio e sul de uma faixa em pé. */
    readonly vertical: readonly [string, string, string];
  };
  /**
   * Cantos INTERNOS: os 4 lados são "o mesmo", mas a diagonal não (a junção
   * de dois caminhos, a curva de um rio). Sem eles, fica um degrau no canto.
   */
  readonly inner?: {
    readonly nw: string;
    readonly ne: string;
    readonly sw: string;
    readonly se: string;
  };
  /** Outros tiles que contam como "o mesmo" (ex.: o cais sobre a água não vira margem). */
  readonly joins?: readonly string[];
}

/**
 * TEMA: a ARTE de uma mitologia (folhas, tiles, estruturas, elenco, objetos).
 *
 * Não diz ONDE nada fica: isso é do mapa de cada caso (`CaseMap`, em maps/).
 * Assim os casos nórdicos compartilham a mesma arte, e cada um traz só a sua
 * planta. Adicionar a mitologia egípcia = criar outro objeto que cumpre este
 * contrato, sem tocar nas cenas. É o "O" do SOLID (aberto para extensão,
 * fechado para modificação).
 */
export interface Theme {
  readonly id: string;
  readonly name: string;

  /** Folhas de sprites usadas pelo tema, por apelido. */
  readonly sheets: Readonly<Record<string, SpriteSheet>>;

  /** Autoria e licença da arte. */
  readonly credits: readonly string[];

  /** Tiles do chão, por nome. A ordem define o índice no tileset montado no boot. */
  readonly tiles: Readonly<Record<string, TileDefinition>>;

  /**
   * Variações automáticas: onde o mapa diz "snow", às vezes usa "snow-tuft".
   * A escolha é determinística pela posição (o mapa sai sempre igual) e quebra a repetição.
   * Repetir um nome na lista aumenta a chance dele.
   */
  readonly tileVariants?: Readonly<Record<string, readonly string[]>>;

  /** Tiles com bordas automáticas, pelo nome base (ver `AutoTile`). */
  readonly autotiles?: Readonly<Record<string, AutoTile>>;

  readonly structures: Readonly<Record<string, Structure>>;
  readonly animations: Readonly<Record<string, Animation>>;

  /**
   * O ELENCO, por id: o mesmo id de suspeito da API (Loki é "loki" em qualquer
   * caso), mais "player" e figurantes (ex.: o corpo de Baldr).
   */
  readonly characters: Readonly<Record<string, CharacterArt>>;

  /** Objetos de cena (dardo, chifre...), por nome. O mapa do caso liga cada pista a um. */
  readonly objects: Readonly<Record<string, SheetFrame>>;
}
