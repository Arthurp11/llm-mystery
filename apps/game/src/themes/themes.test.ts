import { describe, expect, it } from 'vitest';
import { tileIndexMatrix } from '../pixel/textures.js';
import { ALL_THEMES } from './index.js';
import type { SheetFrame, TilePoint, TileRect } from './theme.js';

/**
 * Testes de CONTEÚDO para todos os temas registrados.
 * Um tema novo (ex.: egípcio) passa por estas mesmas checagens automaticamente.
 */
describe.each(ALL_THEMES.map((t) => [t.id, t] as const))('tema "%s"', (_id, theme) => {
  const { rows, legend } = theme.map;
  const width = rows[0]!.length;
  const height = rows.length;
  const p = theme.placements;
  const tileAt = (pt: TilePoint) =>
    theme.tiles[legend[rows[Math.floor(pt.y)]![Math.floor(pt.x)]!]!];
  const insideMap = (pt: TilePoint) => pt.x >= 0 && pt.x < width && pt.y >= 0 && pt.y < height;

  /** Toda referência a um quadro de folha, com um nome para a mensagem de erro. */
  const frames: [string, SheetFrame][] = [
    ...Object.entries(theme.tiles).flatMap(([name, tile]) =>
      tile.layers.map((layer, i): [string, SheetFrame] => [`tile ${name}[${i}]`, layer]),
    ),
    ...Object.entries(theme.objects).map(([id, f]): [string, SheetFrame] => [`objeto ${id}`, f]),
    ...Object.entries(theme.characters).flatMap(([id, art]): [string, SheetFrame][] =>
      art.fallen ? [[`${id} caído`, art.fallen]] : [],
    ),
    ...Object.entries(theme.animations).flatMap(([name, a]) =>
      a.frames.map((frame): [string, SheetFrame] => [
        `animação ${name}`,
        { sheet: a.sheet, frame },
      ]),
    ),
  ];

  /** Áreas sólidas das estruturas no mapa, em tiles. */
  const solidAreas: [string, TileRect][] = p.structures.flatMap(({ structure, at }) => {
    const f = theme.structures[structure]?.footprint;
    return f
      ? [[structure, { x: at.x + f.x, y: at.y + f.y, width: f.width, height: f.height }]]
      : [];
  });
  /** O personagem/objeto ocupa o tile inteiro: basta tocar a área sólida para ficar preso. */
  const blocked = (pt: TilePoint) =>
    solidAreas.find(
      ([, r]) => pt.x < r.x + r.width && pt.x + 1 > r.x && pt.y < r.y + r.height && pt.y + 1 > r.y,
    );

  it('has a rectangular map using only known tiles', () => {
    for (const row of rows) {
      expect(row).toHaveLength(width);
      for (const ch of row) {
        expect(legend, `caractere "${ch}" sem legenda`).toHaveProperty(ch);
        expect(theme.tiles).toHaveProperty(legend[ch]!);
      }
    }
  });

  it('only references frames that exist in a declared sheet', () => {
    for (const [name, ref] of frames) {
      const sheet = theme.sheets[ref.sheet];
      expect(sheet, `${name}: folha "${ref.sheet}" não declarada`).toBeDefined();
      expect(Number.isInteger(ref.frame) && ref.frame >= 0, `${name}: quadro inválido`).toBe(true);
      expect(ref.frame, `${name}: quadro fora da folha`).toBeLessThan(sheet!.columns * sheet!.rows);
    }
  });

  it('cuts every structure inside its sheet', () => {
    for (const [name, s] of Object.entries(theme.structures)) {
      const sheet = theme.sheets[s.sheet];
      expect(sheet, `${name}: folha "${s.sheet}" não declarada`).toBeDefined();
      const column = s.frame % sheet!.columns;
      const row = Math.floor(s.frame / sheet!.columns);
      expect(column + s.width, `${name} passa da borda direita`).toBeLessThanOrEqual(
        sheet!.columns,
      );
      expect(row + s.height, `${name} passa da borda de baixo`).toBeLessThanOrEqual(sheet!.rows);
    }
  });

  it('gives every character a 4-direction walk sheet', () => {
    for (const [id, art] of Object.entries(theme.characters)) {
      const sheet = theme.sheets[art.walk];
      expect(sheet, `${id}: folha "${art.walk}" não declarada`).toBeDefined();
      expect(sheet!.columns, `${id}: a folha precisa de 4 colunas (direções)`).toBe(4);
      expect(sheet!.rows, `${id}: a folha precisa de 4+ linhas (passos)`).toBeGreaterThanOrEqual(4);
    }
  });

  it('credits the art', () => {
    expect(theme.credits.length).toBeGreaterThan(0);
  });

  it('places people and clues inside the map, on walkable ground and reachable', () => {
    const points: [string, TilePoint][] = [
      ['player', p.player],
      ...Object.entries(p.suspects),
      ...Object.entries(p.examinables),
    ];
    for (const [name, pt] of points) {
      expect(insideMap(pt), `${name} fora do mapa`).toBe(true);
      expect(tileAt(pt)?.solid, `${name} está num tile sólido`).toBe(false);
      expect(blocked(pt)?.[0], `${name} está dentro de uma estrutura`).toBeUndefined();
    }
  });

  it('places only existing structures, animations and decorations, touching the map', () => {
    for (const { structure, at } of p.structures) {
      const s = theme.structures[structure];
      expect(s, `estrutura "${structure}" não existe`).toBeDefined();
      const touches = at.x + s!.width > 0 && at.x < width && at.y + s!.height > 0 && at.y < height;
      expect(touches, `${structure} em (${at.x}, ${at.y}) está fora do mapa`).toBe(true);
    }
    for (const a of p.animations) {
      expect(theme.animations, `animação "${a.animation}"`).toHaveProperty(a.animation);
      expect(insideMap(a.at)).toBe(true);
    }
    for (const d of p.decorations) {
      expect(theme.characters, `decoração "${d.character}"`).toHaveProperty(d.character);
      if (d.fallen) expect(theme.characters[d.character]!.fallen).toBeDefined();
    }
  });

  it('has art for every placed suspect and examinable, and for the player', () => {
    for (const id of [...Object.keys(p.suspects), 'player']) {
      expect(theme.characters, `sem sprite para "${id}"`).toHaveProperty(id);
    }
    for (const id of Object.keys(p.examinables)) {
      expect(theme.objects, `sem sprite para "${id}"`).toHaveProperty(id);
    }
  });
});

describe('tileIndexMatrix', () => {
  it('converts the text map into tile indexes and lists the solid ones', () => {
    const [theme] = ALL_THEMES;
    const { data, solid } = tileIndexMatrix(theme!);
    const names = Object.keys(theme!.tiles);

    expect(data).toHaveLength(theme!.map.rows.length);
    expect(names[data[0]![39]!]).toMatch(/^sky/); // canto superior direito: o céu da Bifröst
    expect(solid).toContain(names.indexOf('sky'));
    expect(solid).not.toContain(names.indexOf('snow'));
    expect(solid).not.toContain(names.indexOf('bridge-top'));
  });
});
