import type { CaseMap } from '../maps/case-map.js';
import type { AutoTile } from '../themes/theme.js';

/**
 * Converte o chão em texto em NOMES de tile, aplicando o autotile: cada
 * célula de um tile com bordas automáticas vira a peça certa conforme os
 * 4 vizinhos (e, no miolo, as 4 diagonais). As outras ficam como estão.
 *
 * Fora do mapa conta como "o mesmo": um rio que sai pela borda não ganha margem ali.
 */
export function resolveGround(
  ground: CaseMap['ground'],
  autotiles: Readonly<Record<string, AutoTile>> = {},
): string[][] {
  const base = ground.rows.map((row) => [...row].map((ch) => ground.legend[ch] ?? ''));

  return base.map((row, y) =>
    row.map((name, x) => {
      const auto = autotiles[name];
      if (!auto) return name;

      const same = (dx: number, dy: number) => {
        const other = base[y + dy]?.[x + dx];
        if (other === undefined) return true; // fora do mapa
        return other === name || (auto.joins?.includes(other) ?? false);
      };
      return pieceFor(auto, name, {
        n: !same(0, -1),
        e: !same(1, 0),
        s: !same(0, 1),
        w: !same(-1, 0),
        nw: !same(-1, -1),
        ne: !same(1, -1),
        sw: !same(-1, 1),
        se: !same(1, 1),
      });
    }),
  );
}

/** Que lados (e diagonais) encostam em outra coisa. */
interface Open {
  readonly n: boolean;
  readonly e: boolean;
  readonly s: boolean;
  readonly w: boolean;
  readonly nw: boolean;
  readonly ne: boolean;
  readonly sw: boolean;
  readonly se: boolean;
}

function pieceFor(auto: AutoTile, center: string, open: Open): string {
  const { n, e, s, w } = open;
  // Faixa de 1 tile: aberta dos dois lados opostos.
  if ((n && s) || (e && w)) {
    if (!auto.strips) return center;
    if (n && s && !(e && w)) {
      const [west, middle, east] = auto.strips.horizontal;
      return w ? west : e ? east : middle;
    }
    if (e && w && !(n && s)) {
      const [north, middle, south] = auto.strips.vertical;
      return n ? north : s ? south : middle;
    }
    return center; // ilhada nos 4 lados
  }
  const edges = auto.edges;
  if (n) return w ? edges.nw : e ? edges.ne : edges.n;
  if (s) return w ? edges.sw : e ? edges.se : edges.s;
  if (w) return edges.w;
  if (e) return edges.e;
  // Miolo: só a diagonal pode ser outra coisa (canto interno).
  const inner = auto.inner;
  if (inner) {
    if (open.nw) return inner.nw;
    if (open.ne) return inner.ne;
    if (open.sw) return inner.sw;
    if (open.se) return inner.se;
  }
  return center;
}
