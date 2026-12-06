import type { Theme, TilePoint } from '../theme.js';
import { norseAnimations, norseCharacters, norseObjects, norseStructures } from './art.js';
import { norseMap } from './map.js';
import { norseCredits, norseSheets } from './sheets.js';
import { norseTiles, norseTileVariants } from './tiles.js';

const FIRE_LIGHT = 0xff8a3a;
const LANTERN_LIGHT = 0xffc46b;

const place = (structure: string, x: number, y: number) => ({ structure, at: { x, y } });

/** Pinheiros alternando os dois tipos, para a borda não parecer carimbada. */
const pines = (points: readonly TilePoint[]) =>
  points.map((p, i) => place(i % 3 === 1 ? 'pine-white' : 'pine-snow', p.x, p.y));

const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** A cena: Asgard no inverno, onde os deuses brincavam de atirar coisas em Baldr. */
const FOREST = pines([
  // bordas (topo, base e lado oeste)
  ...range(0, 32, 2).map((x) => ({ x, y: -1 })),
  ...range(0, 32, 2).map((x) => ({ x, y: 20 })),
  ...range(1, 19, 2).map((y) => ({ x: 0, y })),
  // o bosque a oeste de Valhalla
  { x: 3, y: 2 },
  { x: 6, y: 1 },
  { x: 8, y: 4 },
  { x: 3, y: 5 },
  { x: 7, y: 12 },
  { x: 3, y: 13 },
  { x: 5, y: 16 },
  { x: 9, y: 17 },
  { x: 2, y: 17 },
  { x: 9, y: 8 },
  // alguns pinheiros soltos no resto do mapa
  { x: 29, y: 2 },
  { x: 31, y: 16 },
  { x: 25, y: 17 },
  { x: 13, y: 16 },
]);

export const norseTheme: Theme = {
  id: 'norse',
  name: 'Asgard',
  sheets: norseSheets,
  credits: norseCredits,
  tiles: norseTiles,
  tileVariants: norseTileVariants,
  map: norseMap,
  structures: norseStructures,
  animations: norseAnimations,
  characters: norseCharacters,
  objects: norseObjects,
  atmosphere: {
    night: { color: 0x0a1030, alpha: 0.28 },
    snow: { sheet: 'snowflake', columns: [{ from: 0, to: 40 }] },
  },
  placements: {
    player: { x: 20, y: 16 },
    suspects: {
      loki: { x: 13, y: 9 },
      tyr: { x: 25, y: 11 },
      heimdall: { x: 30, y: 12 }, // perto da Bifröst que deveria vigiar
      freya: { x: 15, y: 13 },
      hodr: { x: 18, y: 14 },
    },
    examinables: {
      'mistletoe-dart': { x: 23, y: 13 }, // ao lado do corpo
      'red-hair': { x: 6, y: 10 }, // junto ao toco do carvalho, a oeste
      'empty-post': { x: 36, y: 11 }, // largado na Bifröst
    },
    decorations: [{ character: 'baldr', at: { x: 21.5, y: 12.6 }, fallen: true }],
    structures: [
      ...FOREST,
      // o carvalho do visco e o galho cortado
      place('oak-bare', 4, 8),
      place('stump', 6, 9),
      // Valhalla e o acampamento dos deuses
      place('hall', 18, 1),
      place('banner', 16, 4),
      place('banner', 23, 4),
      place('tent', 11, 2),
      place('tent', 25, 2),
      place('firewood', 11, 6),
      place('barrel', 28, 5),
      place('barrel', 29, 6),
      place('lantern', 15, 6),
      place('lantern', 31, 8),
      // a fogueira e a festa
      place('firepit', 19, 9),
      place('log-bench', 15, 10),
      place('spit', 23, 8),
      place('stump-table', 26, 13),
      place('pelt', 21, 12),
      place('log-bench', 21, 16),
    ],
    animations: [
      // três chamas sobre a fogueira (sortY = logo abaixo do anel, para ficarem por cima dele)
      {
        animation: 'fire',
        at: { x: 20, y: 10.3 },
        sortY: 11.1,
        light: { color: FIRE_LIGHT, radius: 100 },
      },
      { animation: 'fire', at: { x: 19.65, y: 10.45 }, sortY: 11.1 },
      { animation: 'fire', at: { x: 20.35, y: 10.5 }, sortY: 11.1 },
      { animation: 'flag', at: { x: 12.5, y: 2.2 } },
      { animation: 'flag', at: { x: 26.5, y: 2.2 } },
    ],
    lights: [
      { at: { x: 15.5, y: 6.4 }, light: { color: LANTERN_LIGHT, radius: 44 } },
      { at: { x: 31.5, y: 8.4 }, light: { color: LANTERN_LIGHT, radius: 44 } },
    ],
  },
};
