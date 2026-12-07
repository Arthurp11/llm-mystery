import type { AutoTile, SheetFrame, TileDefinition, TilePainter } from '../theme.js';

const floor = (frame: number): SheetFrame => ({ sheet: 'floor', frame });
const detail = (frame: number): SheetFrame => ({ sheet: 'floor-detail', frame });
const water = (frame: number): SheetFrame => ({ sheet: 'water', frame });

/**
 * Os quadros de um conjunto com bordas, como o pacote desenha: um bloco 3x3
 * (cantos, lados e miolo) e, opcionalmente, as faixas de 1 tile de largura.
 */
interface Slices {
  readonly nw: number;
  readonly n: number;
  readonly ne: number;
  readonly w: number;
  readonly center: number;
  readonly e: number;
  readonly sw: number;
  readonly s: number;
  readonly se: number;
  /** Faixa deitada (oeste, meio, leste) e em pé (norte, meio, sul). */
  readonly horizontal?: readonly [number, number, number];
  readonly vertical?: readonly [number, number, number];
  /** Cantos internos (a diagonal é outra coisa). */
  readonly inner?: {
    readonly nw: number;
    readonly ne: number;
    readonly sw: number;
    readonly se: number;
  };
}

/**
 * Monta os tiles (um por peça) e o autotile de um conjunto com bordas.
 * `under` vai por baixo de cada peça: as tábuas têm frestas transparentes,
 * e por elas aparece a água do cais ou a neve do assoalho.
 */
function edged(
  name: string,
  sheet: string,
  f: Slices,
  options: { solid: boolean; under?: SheetFrame; joins?: readonly string[] },
): { tiles: Record<string, TileDefinition>; autotile: AutoTile } {
  const tile = (frame: number): TileDefinition => ({
    layers: options.under ? [options.under, { sheet, frame }] : [{ sheet, frame }],
    solid: options.solid,
  });
  const tiles: Record<string, TileDefinition> = { [name]: tile(f.center) };
  const piece = (suffix: string, frame: number) => {
    tiles[`${name}-${suffix}`] = tile(frame);
    return `${name}-${suffix}`;
  };
  const strip = (axis: 'h' | 'v', frames: readonly [number, number, number]) =>
    frames.map((frame, i) => piece(`${axis}${i}`, frame)) as [string, string, string];

  const autotile: AutoTile = {
    edges: {
      nw: piece('nw', f.nw),
      n: piece('n', f.n),
      ne: piece('ne', f.ne),
      w: piece('w', f.w),
      e: piece('e', f.e),
      sw: piece('sw', f.sw),
      s: piece('s', f.s),
      se: piece('se', f.se),
    },
    ...(f.horizontal && f.vertical
      ? { strips: { horizontal: strip('h', f.horizontal), vertical: strip('v', f.vertical) } }
      : {}),
    ...(f.inner
      ? {
          inner: {
            nw: piece('inw', f.inner.nw),
            ne: piece('ine', f.inner.ne),
            sw: piece('isw', f.inner.sw),
            se: piece('ise', f.inner.se),
          },
        }
      : {}),
    ...(options.joins ? { joins: options.joins } : {}),
  };
  return { tiles, autotile };
}

/** Tábuas: a plataforma 3x3 (a frente mostra as estacas) e as faixas de 1 tile. */
const PLANKS: Slices = {
  nw: 336,
  n: 337,
  ne: 338,
  w: 364,
  center: 365,
  e: 366,
  sw: 392,
  s: 393,
  se: 394,
  horizontal: [420, 421, 422],
  vertical: [339, 367, 395],
};

const GRASS = floor(264);
const RIVER = water(197);
const SEA = water(42);

/** Caminhos de terra na grama (bloco de grama clara do TilesetFloor). */
const dirt = edged(
  'dirt',
  'floor',
  {
    nw: 154,
    n: 155,
    ne: 156,
    w: 176,
    center: 177,
    e: 178,
    sw: 198,
    s: 199,
    se: 200,
    horizontal: [220, 221, 222],
    vertical: [157, 179, 201],
    inner: { nw: 204, ne: 203, sw: 182, se: 181 },
  },
  // O caminho emenda direto na ponte, no cais e no assoalho (sem beira de grama).
  { solid: false, joins: ['bridge', 'pier', 'deck', 'deck-snow'] },
);

/** Rio com margem de grama (TilesetWater). A ponte não vira margem. */
const river = edged(
  'river',
  'water',
  {
    nw: 168,
    n: 169,
    ne: 170,
    w: 196,
    center: 197,
    e: 198,
    sw: 224,
    s: 225,
    se: 226,
    horizontal: [252, 253, 254],
    vertical: [171, 199, 227],
    inner: { nw: 230, ne: 229, sw: 202, se: 201 },
  },
  { solid: true, joins: ['bridge'] },
);

/** Mar com margem de neve (TilesetWater). O cais não vira margem. */
const sea = edged(
  'sea',
  'water',
  {
    nw: 13,
    n: 14,
    ne: 15,
    w: 41,
    center: 42,
    e: 43,
    sw: 69,
    s: 70,
    se: 71,
    horizontal: [97, 98, 99],
    vertical: [16, 44, 72],
    inner: { nw: 75, ne: 74, sw: 47, se: 46 },
  },
  { solid: true, joins: ['pier'] },
);

/** Tábuas sobre a água (cais e ponte) e sobre o chão (o assoalho dos cômodos). */
const pier = edged('pier', 'water', PLANKS, { solid: false, under: SEA });
const bridge = edged('bridge', 'water', PLANKS, { solid: false, under: RIVER });
const deck = edged('deck', 'water', PLANKS, { solid: false, under: GRASS });
const deckSnow = edged('deck-snow', 'water', PLANKS, { solid: false, under: floor(418) });

const SNOW = floor(418);
const SKY = '#141a33';
const OUTLINE = '#141b1b'; // o contorno escuro usado em todo o pacote

/** Estrelas espalhadas: algumas fracas, poucas brilhantes (com um "brilho" em cruz). */
const stars =
  (count: number, aurora = false): TilePainter =>
  (ctx, ox, oy, random) => {
    if (aurora) {
      ctx.fillStyle = 'rgba(80, 220, 160, 0.16)';
      for (let x = 0; x < 16; x++) {
        const y = 6 + Math.round(Math.sin(x / 2.5) * 2);
        ctx.fillRect(ox + x, oy + y, 1, 4);
      }
    }
    for (let i = 0; i < count; i++) {
      const x = ox + 1 + Math.floor(random() * 14);
      const y = oy + 1 + Math.floor(random() * 14);
      const bright = random() < 0.25;
      ctx.fillStyle = bright ? '#fff6d8' : '#6f7aa8';
      ctx.fillRect(x, y, 1, 1);
      if (bright) {
        ctx.fillStyle = 'rgba(255, 246, 216, 0.35)';
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
      }
    }
  };

/** As 6 faixas da Bifröst (cores da paleta do pacote), 4px cada, em 2 tiles de altura. */
const RAINBOW = ['#d14b34', '#ef914f', '#f7d668', '#74a334', '#4d9be6', '#8f3e56'];
const BRIDGE_TOP = 4; // y (no tile de cima) onde começa a ponte

/** Pinta a metade de cima (`half` 0) ou de baixo (1) da ponte de arco-íris. */
const rainbowBridge =
  (half: 0 | 1): TilePainter =>
  (ctx, ox, oy) => {
    for (let y = 0; y < 16; y++) {
      const band = Math.floor((half * 16 + y - BRIDGE_TOP) / 4);
      const edge = half * 16 + y === BRIDGE_TOP - 1 || band === RAINBOW.length;
      if (edge) {
        ctx.fillStyle = OUTLINE;
        ctx.fillRect(ox, oy + y, 16, 1);
      } else if (band >= 0 && band < RAINBOW.length) {
        ctx.fillStyle = RAINBOW[band]!;
        ctx.fillRect(ox, oy + y, 16, 1);
      }
    }
    // Brilho: um pontinho claro que "corre" pela ponte (sugere luz, não tábuas).
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(ox + 5, oy + (half === 0 ? BRIDGE_TOP + 1 : 2), 3, 1);
  };

export const norseTiles: Record<string, TileDefinition> = {
  snow: { layers: [SNOW], solid: false },
  'snow-a': { layers: [floor(419)], solid: false },
  'snow-b': { layers: [floor(420)], solid: false },
  'snow-c': { layers: [floor(421)], solid: false },
  'snow-tuft': { layers: [SNOW, detail(49)], solid: false },
  'snow-tuft-b': { layers: [SNOW, detail(51)], solid: false },
  /** Beira de Asgard: a neve termina numa borda de pedra. */
  'snow-edge': { layers: [{ sheet: 'relief', frame: 23 }], solid: true },
  sky: { fill: SKY, paint: stars(2), layers: [], solid: true },
  'sky-stars': { fill: SKY, paint: stars(4), layers: [], solid: true },
  'sky-aurora': { fill: SKY, paint: stars(2, true), layers: [], solid: true },
  'bridge-top': { fill: SKY, paint: rainbowBridge(0), layers: [], solid: false },
  'bridge-bottom': { fill: SKY, paint: rainbowBridge(1), layers: [], solid: false },

  // Grama clara (a casa de Hreidmar), com tufos para quebrar a repetição.
  grass: { layers: [GRASS], solid: false },
  'grass-a': { layers: [floor(265)], solid: false },
  'grass-b': { layers: [floor(266)], solid: false },
  'grass-c': { layers: [floor(267)], solid: false },
  'grass-d': { layers: [floor(268)], solid: false },
  ...dirt.tiles,
  'dirt-b': { layers: [floor(230)], solid: false },
  'dirt-twig': { layers: [floor(242)], solid: false },
  'dirt-stone': { layers: [floor(243)], solid: false },
  ...river.tiles,
  ...sea.tiles,
  ...pier.tiles,
  ...bridge.tiles,
  ...deck.tiles,
  ...deckSnow.tiles,
};

export const norseAutotiles: Record<string, AutoTile> = {
  dirt: dirt.autotile,
  river: river.autotile,
  sea: sea.autotile,
  pier: pier.autotile,
  bridge: bridge.autotile,
  deck: deck.autotile,
  'deck-snow': deckSnow.autotile,
};

export const norseTileVariants: Record<string, readonly string[]> = {
  snow: [
    ...Array<string>(10).fill('snow'),
    'snow-a',
    'snow-b',
    'snow-c',
    'snow-tuft',
    'snow-tuft-b',
  ],
  sky: ['sky', 'sky', 'sky-stars', 'sky-aurora'],
  grass: [...Array<string>(8).fill('grass'), 'grass-a', 'grass-b', 'grass-c', 'grass-d'],
  dirt: [...Array<string>(6).fill('dirt'), 'dirt-b', 'dirt-twig', 'dirt-stone'],
};
