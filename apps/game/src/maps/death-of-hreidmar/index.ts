import { NORSE_LIGHTS } from '../../themes/norse/art.js';
import { place, range, type CaseMap } from '../case-map.js';
import { brazier, cutawayRoom, trees, wallShield } from '../norse-pieces.js';
import { hreidmarGround } from './ground.js';

const GREEN = ['tree', 'pine', 'tree-b', 'tree-roots'];
const YARD_FIRE = brazier(14, 8);

/** A mata em volta do sítio: bordas do mapa e alguns bosques soltos. */
const WOODS = [
  ...trees(
    GREEN,
    range(0, 38, 2)
      .filter((x) => x !== 30 && x !== 32) // o rio entra pela borda
      .map((x) => ({ x, y: -1 })),
  ),
  ...trees(
    GREEN,
    range(0, 38, 2)
      .filter((x) => x !== 20 && x !== 30 && x !== 32) // o caminho e o rio saem pela borda
      .map((x) => ({ x, y: 22 })),
  ),
  ...trees(
    GREEN,
    range(1, 19, 2)
      .filter((y) => y !== 11) // o caminho do oeste
      .map((y) => ({ x: 0, y })),
  ),
  ...trees(
    GREEN,
    range(1, 19, 2)
      .filter((y) => y !== 11) // o caminho do leste
      .map((y) => ({ x: 38, y })),
  ),
  place('grove', 2, 3),
  place('pine-grove', 2, 18),
  place('grove', 24, 18),
  place('tree-roots', 27, 5),
  place('tree', 6, 7),
  place('pine', 14, 19),
  place('tree-b', 35, 21),
  place('boulders', 25, 14),
  place('rock', 29, 8),
  place('rock-gray', 34, 19),
];

/** Caso 2: A Morte de Hreidmar. O sítio do rei-feiticeiro ao entardecer, com o ouro de Otr. */
export const deathOfHreidmarMap: CaseMap = {
  caseId: 'death-of-hreidmar',
  themeId: 'norse',
  place: 'a casa de Hreidmar',
  ground: hreidmarGround,
  atmosphere: {
    night: { color: 0x2a1838, alpha: 0.3 }, // entardecer: um véu roxo quente
  },
  placements: {
    player: { x: 20, y: 19 },
    suspects: {
      fafnir: { x: 15, y: 10 }, // perto do quarto, de olho no ouro
      regin: { x: 8, y: 15 }, // na forja
      lyngheid: { x: 11, y: 14 }, // junto ao fogo
      loki: { x: 36, y: 7 }, // na cabana de hóspedes, do outro lado do rio
      andvari: { x: 36, y: 16 }, // na margem do rio
    },
    examinables: {
      'sword-wound': { at: { x: 19, y: 5 }, object: 'blood-pool' }, // ao lado da cama
      'smith-hammer': { at: { x: 21, y: 10 }, object: 'hammer' }, // na soleira do quarto
      'pike-scales': { at: { x: 34, y: 17 }, object: 'scales' }, // na margem do rio
    },
    decorations: [{ character: 'hreidmar', at: { x: 18, y: 4.5 }, fallen: true }],
    structures: [
      ...WOODS,
      // o quarto do rei: a cama, o ouro de Otr e o baú
      ...cutawayRoom({ x: 16, y: 1, width: 9, depth: 6, doorX: 20 }),
      wallShield('red', 19, 2),
      wallShield('blue', 21, 2),
      place('bed-red', 17, 3),
      place('gold-hoard', 21, 3),
      place('chest', 23, 3),
      place('table', 20, 6),
      place('crate', 23, 7),
      // a casa comprida da família
      place('longhouse', 9, 2),
      place('banner', 8, 5),
      place('banner', 13, 5),
      // a forja de Regin
      place('forge', 3, 13),
      place('anvil', 5, 14),
      place('workbench', 6, 13),
      place('firewood', 3, 16),
      place('weapon-rack', 8, 13), // o que Regin forjou
      YARD_FIRE.structure,
      // o fogo do pátio
      place('firepit', 13, 14),
      place('log-bench', 12, 17),
      // a cabana de hóspedes, do outro lado do rio
      place('hut', 35, 4),
      place('lantern', 34, 6),
      place('firewood', 35, 2),
      place('cart', 36, 9),
    ],
    animations: [
      {
        animation: 'fire',
        at: { x: 14, y: 15.3 },
        sortY: 16.1,
        light: { color: NORSE_LIGHTS.fire, radius: 90 },
      },
      { animation: 'fire', at: { x: 13.65, y: 15.45 }, sortY: 16.1 },
      { animation: 'fire', at: { x: 14.35, y: 15.5 }, sortY: 16.1 },
      YARD_FIRE.flame,
    ],
    lights: [
      { at: { x: 4, y: 13.8 }, light: { color: NORSE_LIGHTS.forge, radius: 50 } },
      { at: { x: 34.5, y: 6.4 }, light: { color: NORSE_LIGHTS.lantern, radius: 44 } },
    ],
  },
};
