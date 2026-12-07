import { NORSE_LIGHTS } from '../themes/norse/art.js';
import type { TilePoint } from '../themes/theme.js';
import { place } from './case-map.js';

/**
 * Peças de montar dos mapas NÓRDICOS (usam nomes de estruturas do tema norse).
 */

/** Árvores alternando os tipos dados, para uma fileira não parecer carimbada. */
export const trees = (kinds: readonly string[], points: readonly TilePoint[]) =>
  points.map((p, i) => place(kinds[i % kinds.length]!, p.x, p.y));

/**
 * CÔMODO EM CORTE: o quarto visto "sem teto", como nos RPGs de cima.
 *
 * A parede do fundo é a paliçada alta (2 tiles); as laterais e a frente são
 * cercas baixas, para enxergar quem está lá dentro. O assoalho é do mapa
 * (tiles de tábua no chão); aqui ficam só as paredes.
 *
 *   x                     x + width - 1
 *   ┌ ▓ ▓ ▓ ▓ ▓ ▓ ▓ ┐   y        (paliçada, 2 tiles de altura)
 *   │               │   y + 2 ... (laterais, `depth` linhas)
 *   └ ─ ─ ─   ─ ─ ─ ┘   y + 2 + depth (frente, com a porta em `doorX`)
 */
export function cutawayRoom(room: {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly depth: number;
  readonly doorX: number;
}) {
  const { x, y, width, depth, doorX } = room;
  const right = x + width - 1;
  const front = y + 2 + depth;
  const inner = Array.from({ length: width - 2 }, (_, i) => x + 1 + i);
  const sides = Array.from({ length: depth }, (_, i) => y + 2 + i);
  return [
    place('palisade-nw', x, y),
    ...inner.map((ix) => place('palisade', ix, y)),
    place('palisade-ne', right, y),
    ...sides.flatMap((sy) => [place('rail-v', x, sy), place('rail-v', right, sy)]),
    place('rail-sw', x, front),
    ...inner.filter((ix) => ix !== doorX).map((ix) => place('rail-h', ix, front)),
    place('rail-se', right, front),
  ];
}

/**
 * BRASEIRO aceso: a estrutura (tripé de ferro) e a chama animada por cima,
 * com luz. Devolve as duas partes, para espalhar em `structures` e `animations`.
 */
export function brazier(x: number, y: number) {
  return {
    structure: place('brazier', x, y),
    // A chama sai da bacia (meio tile abaixo do topo) e fica por cima do tripé no y-sort.
    flame: {
      animation: 'fire',
      at: { x: x + 0.5, y: y + 0.6 },
      sortY: y + 2.05,
      light: { color: NORSE_LIGHTS.fire, radius: 56 },
    },
  };
}

/**
 * Escudo pendurado na parede, na linha de BAIXO dela (`wallRow`). Fica um
 * pouquinho abaixo, para a base passar a da parede e ele ser desenhado por
 * cima no y-sort (a ordem de desenho segue a base de cada imagem).
 */
export const wallShield = (kind: 'red' | 'blue', x: number, wallRow: number) =>
  place(`shield-${kind}`, x, wallRow + 0.05);
