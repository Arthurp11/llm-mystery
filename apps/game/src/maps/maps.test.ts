import { describe, expect, it } from 'vitest';
import { tileIndexMatrix } from '../pixel/textures.js';
import { getTheme } from '../themes/index.js';
import type { Theme, TilePoint, TileRect } from '../themes/theme.js';
import type { CaseMap } from './case-map.js';
import { ALL_CASE_MAPS, getCaseMap, missingFromMap } from './index.js';

/**
 * Testes de CONTEÚDO para todos os mapas registrados, conferidos contra a arte
 * do tema que cada um usa. Um mapa novo passa por estas checagens sozinho.
 */
describe.each(ALL_CASE_MAPS.map((m) => [m.caseId, m] as const))('mapa "%s"', (_id, caseMap) => {
  const theme = getTheme(caseMap.themeId) as Theme;
  const { rows, legend } = caseMap.ground;
  const width = rows[0]!.length;
  const height = rows.length;
  const p = caseMap.placements;
  const tileAt = (pt: TilePoint) =>
    theme.tiles[legend[rows[Math.floor(pt.y)]![Math.floor(pt.x)]!]!];
  const insideMap = (pt: TilePoint) => pt.x >= 0 && pt.x < width && pt.y >= 0 && pt.y < height;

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

  it('uses a registered theme', () => {
    expect(theme, `tema "${caseMap.themeId}" não registrado`).toBeDefined();
  });

  it('has a rectangular ground using only tiles of its theme', () => {
    for (const row of rows) {
      expect(row).toHaveLength(width);
      for (const ch of row) {
        expect(legend, `caractere "${ch}" sem legenda`).toHaveProperty(ch);
        expect(theme.tiles).toHaveProperty(legend[ch]!);
      }
    }
  });

  it('places people and clues inside the map, on walkable ground and reachable', () => {
    const points: [string, TilePoint][] = [
      ['player', p.player],
      ...Object.entries(p.suspects),
      ...Object.entries(p.examinables).map(([id, e]): [string, TilePoint] => [id, e.at]),
    ];
    for (const [name, pt] of points) {
      expect(insideMap(pt), `${name} fora do mapa`).toBe(true);
      expect(tileAt(pt)?.solid, `${name} está num tile sólido`).toBe(false);
      expect(blocked(pt)?.[0], `${name} está dentro de uma estrutura`).toBeUndefined();
    }
  });

  it('places only structures, animations, characters and objects that the theme has', () => {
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
    for (const id of Object.keys(p.suspects)) {
      expect(theme.characters, `sem sprite para o suspeito "${id}"`).toHaveProperty(id);
    }
    for (const [id, { object }] of Object.entries(p.examinables)) {
      expect(theme.objects, `pista "${id}": objeto "${object}" não existe`).toHaveProperty(object);
    }
  });

  it('only snows with a sheet of the theme', () => {
    const snow = caseMap.atmosphere.snow;
    if (snow) expect(theme.sheets).toHaveProperty(snow.sheet);
  });
});

describe('registro de mapas', () => {
  it('has one map per case', () => {
    const ids = ALL_CASE_MAPS.map((m) => m.caseId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('finds a map by case id', () => {
    expect(getCaseMap('death-of-baldr')?.place).toBe('Asgard');
    expect(getCaseMap('nao-existe')).toBeUndefined();
  });
});

describe('missingFromMap', () => {
  const caseMap = getCaseMap('death-of-baldr') as CaseMap;
  const theme = getTheme('norse') as Theme;
  const start = {
    themeId: 'norse',
    suspects: [{ id: 'loki', name: 'Loki', role: '' }],
    examinables: [{ id: 'red-hair', location: '' }],
  };

  it('accepts a game whose suspects and clues are all on the map', () => {
    expect(missingFromMap(caseMap, theme, start)).toEqual([]);
  });

  it('lists what the map forgot, so the case is never silently impossible', () => {
    const missing = missingFromMap(caseMap, theme, {
      themeId: 'egyptian',
      suspects: [...start.suspects, { id: 'set', name: 'Set', role: '' }],
      examinables: [...start.examinables, { id: 'ankh', location: '' }],
    });
    expect(missing).toEqual([
      'o mapa usa o tema "norse", mas o caso é "egyptian"',
      'posição do suspeito "set"',
      'sprite do suspeito "set"',
      'posição da pista "ankh"',
    ]);
  });
});

describe('tileIndexMatrix', () => {
  it('converts the text ground into tile indexes and lists the solid ones', () => {
    const caseMap = getCaseMap('death-of-baldr') as CaseMap;
    const theme = getTheme(caseMap.themeId) as Theme;
    const { data, solid } = tileIndexMatrix(theme, caseMap.ground);
    const names = Object.keys(theme.tiles);

    expect(data).toHaveLength(caseMap.ground.rows.length);
    expect(names[data[0]![39]!]).toMatch(/^sky/); // canto superior direito: o céu da Bifröst
    expect(solid).toContain(names.indexOf('sky'));
    expect(solid).not.toContain(names.indexOf('snow'));
    expect(solid).not.toContain(names.indexOf('bridge-top'));
  });
});
