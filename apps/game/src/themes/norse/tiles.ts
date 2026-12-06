import type { SheetFrame, TileDefinition, TilePainter } from '../theme.js';

const floor = (frame: number): SheetFrame => ({ sheet: 'floor', frame });
const detail = (frame: number): SheetFrame => ({ sheet: 'floor-detail', frame });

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
};
