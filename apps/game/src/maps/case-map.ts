import type { LightSource, TilePoint } from '../themes/theme.js';

/**
 * MAPA DE UM CASO: a planta do lugar onde o crime aconteceu.
 *
 * Usa a arte de um tema (`themeId`), referenciando tiles, estruturas,
 * personagens e objetos pelo NOME. Três casos nórdicos = três mapas
 * diferentes, todos com a mesma arte nórdica.
 *
 * Para um caso novo: criar a pasta `maps/<id-do-caso>/` e registrar em
 * `maps/index.ts`. Os testes (maps.test.ts) checam o mapa contra o tema.
 */
export interface CaseMap {
  /** O mesmo id do caso na API (ex.: "death-of-baldr"). */
  readonly caseId: string;
  /** Tema cuja arte este mapa usa. Tem de ser o mesmo que a API informa para o caso. */
  readonly themeId: string;
  /** Nome do lugar (aparece no carregamento: "Carregando Asgard..."). */
  readonly place: string;

  /** O CHÃO em texto: cada caractere é um tile do tema, segundo a legenda. */
  readonly ground: {
    readonly rows: readonly string[];
    readonly legend: Readonly<Record<string, string>>; // caractere → nome do tile
  };

  /** Clima e iluminação do lugar. */
  readonly atmosphere: {
    /** Véu de "noite" sobre o mapa (as luzes furam esse véu). */
    readonly night: { readonly color: number; readonly alpha: number };
    /** Neve: folha dos flocos (do tema) e faixas de colunas (em tiles) onde neva. */
    readonly snow?: {
      readonly sheet: string;
      readonly columns: readonly { readonly from: number; readonly to: number }[];
    };
  };

  /** Onde cada coisa fica no mapa. */
  readonly placements: {
    readonly player: TilePoint;
    /** Suspeitos, pelo id da API. O sprite é o personagem de mesmo id no tema. */
    readonly suspects: Readonly<Record<string, TilePoint>>;
    /** Pistas de cenário, pelo id da API, com o objeto do tema que as representa. */
    readonly examinables: Readonly<
      Record<string, { readonly at: TilePoint; readonly object: string }>
    >;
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

/* ---------- Ajudantes para escrever mapas ---------- */

/** Uma estrutura com o canto superior esquerdo em (x, y). */
export const place = (structure: string, x: number, y: number) => ({ structure, at: { x, y } });

/** Números de `from` até `to` (inclusive), de `step` em `step`. Bom para fileiras de árvores. */
export const range = (from: number, to: number, step: number): number[] =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
