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
 * TEMA: tudo que é visual e específico de uma mitologia.
 *
 * O resto do jogo (cenas, interface, regras via API) só conhece esta interface.
 * Adicionar a mitologia egípcia = criar outro objeto que cumpre este contrato,
 * sem tocar nas cenas. É o "O" do SOLID (aberto para extensão, fechado para modificação).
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

  /** Mapa do chão em texto: cada caractere é um tile, segundo a legenda. */
  readonly map: {
    readonly rows: readonly string[];
    readonly legend: Readonly<Record<string, string>>; // caractere → nome do tile
  };

  readonly structures: Readonly<Record<string, Structure>>;
  readonly animations: Readonly<Record<string, Animation>>;

  /** Personagens, por id (o mesmo id de suspeito da API, mais "player" e decorações). */
  readonly characters: Readonly<Record<string, CharacterArt>>;

  /** Sprite de cada objeto examinável, por id de pista (o mesmo da API). */
  readonly objects: Readonly<Record<string, SheetFrame>>;

  /** Clima e iluminação. */
  readonly atmosphere: {
    /** Véu de "noite" sobre o mapa (as luzes furam esse véu). */
    readonly night: { readonly color: number; readonly alpha: number };
    /** Neve: folha dos flocos e faixas de colunas (em tiles) onde neva. */
    readonly snow?: {
      readonly sheet: string;
      readonly columns: readonly { readonly from: number; readonly to: number }[];
    };
  };

  /** Onde cada coisa fica no mapa. */
  readonly placements: {
    readonly player: TilePoint;
    readonly suspects: Readonly<Record<string, TilePoint>>;
    readonly examinables: Readonly<Record<string, TilePoint>>;
    /** Personagens sem interação (ex.: o corpo de Baldr). */
    readonly decorations: readonly {
      readonly character: string;
      readonly at: TilePoint;
      readonly fallen?: boolean;
    }[];
    /** Estruturas, pelo canto superior esquerdo (em tiles). */
    readonly structures: readonly { readonly structure: string; readonly at: TilePoint }[];
    /** Animações, pelo ponto de apoio (base, centro), opcionalmente com luz. */
    readonly animations: readonly {
      readonly animation: string;
      readonly at: TilePoint;
      readonly light?: LightSource;
      /** Linha (em tiles) usada no y-sort, se diferente da base. Ex.: o fogo vai por cima da fogueira. */
      readonly sortY?: number;
    }[];
    /** Luzes avulsas (ex.: o lampião), pelo centro. */
    readonly lights?: readonly { readonly at: TilePoint; readonly light: LightSource }[];
  };
}
