import { NORSE_LIGHTS } from '../../themes/norse/art.js';
import { place, range, type CaseMap } from '../case-map.js';
import { brazier, cutawayRoom, trees, wallShield } from '../norse-pieces.js';
import { sigurdGround } from './ground.js';

const SNOWY = ['pine-snow', 'pine-snow', 'pine-white'];
/** Braseiros acesos dos dois lados da porta do salão de Gunnar. */
const HALL_FIRES = [brazier(7, 6), brazier(12, 6)];

/** Pinheiros nevados nas bordas de terra (o mar fecha o sul). */
const FOREST = [
  ...trees(
    SNOWY,
    range(0, 38, 2).map((x) => ({ x, y: -1 })),
  ),
  ...trees(
    SNOWY,
    range(1, 17, 2).map((y) => ({ x: 0, y })),
  ),
  ...trees(
    SNOWY,
    range(1, 17, 2).map((y) => ({ x: 38, y })),
  ),
  place('snow-grove', 2, 2),
  place('pine-snow', 15, 2),
  place('pine-white', 27, 7),
  place('pine-snow', 35, 3),
  place('pine-white', 33, 16),
];

/** Caso 3: A Morte de Sigurd. A aldeia de Gunnar, à beira-mar, numa noite de inverno. */
export const deathOfSigurdMap: CaseMap = {
  caseId: 'death-of-sigurd',
  themeId: 'norse',
  place: 'a aldeia de Gunnar',
  ground: sigurdGround,
  atmosphere: {
    night: { color: 0x0a1030, alpha: 0.34 },
    snow: { sheet: 'snowflake', columns: [{ from: 0, to: 40 }] },
  },
  placements: {
    player: { x: 20, y: 15 },
    suspects: {
      brynhild: { x: 5, y: 9 }, // afastada, perto do salão
      gunnar: { x: 11, y: 9 }, // à porta do próprio salão
      hogni: { x: 18, y: 13 }, // junto ao fogo
      guttorm: { x: 8, y: 15 }, // perto do galpão onde diz ter dormido
      gudrun: { x: 22, y: 5 }, // ao lado do marido
    },
    examinables: {
      'gram-in-doorframe': { at: { x: 22, y: 9 }, object: 'gram' }, // cravada na porta do quarto
      'blood-trail': { at: { x: 6, y: 16 }, object: 'bloody-cloth' }, // no galpão dos barcos
      'curse-runes': { at: { x: 15, y: 7 }, object: 'curse-rune' }, // ao pé da pedra rúnica
    },
    decorations: [{ character: 'sigurd', at: { x: 20, y: 5.4 }, fallen: true }],
    structures: [
      ...FOREST,
      // o salão de Gunnar e a pedra rúnica
      place('hall', 8, 2),
      place('banner', 7, 4),
      place('banner', 12, 4),
      place('runestone', 14, 6),
      ...HALL_FIRES.map((b) => b.structure),
      place('weapon-rack', 3, 6),
      // o quarto de Sigurd e Gudrun, ao lado do salão
      ...cutawayRoom({ x: 18, y: 2, width: 9, depth: 5, doorX: 22 }),
      wallShield('blue', 21, 3),
      wallShield('red', 23, 3),
      place('bed-blue', 19, 4),
      place('chest', 25, 4),
      place('table', 23, 7),
      // a praça, com o fogo
      place('firepit', 15, 12),
      place('log-bench', 14, 15),
      // o galpão dos barcos e a beira-mar
      place('shed', 3, 14),
      place('crate', 2, 16),
      place('rock-gray', 3, 10),
      place('drying-rack', 9, 17),
      place('rowboat', 13, 19),
      place('barrel', 22, 17),
      place('barrel', 23, 17),
      place('lantern', 26, 17),
      place('drakkar', 27, 19),
      // as casas da aldeia
      place('hut', 30, 4),
      place('hut', 34, 9),
      place('hut', 28, 12),
      place('clothesline', 32, 13),
      place('cart', 35, 15),
      place('crate', 31, 6),
      place('firewood', 26, 11),
    ],
    animations: [
      {
        animation: 'fire',
        at: { x: 16, y: 13.3 },
        sortY: 14.1,
        light: { color: NORSE_LIGHTS.fire, radius: 100 },
      },
      { animation: 'fire', at: { x: 15.65, y: 13.45 }, sortY: 14.1 },
      { animation: 'fire', at: { x: 16.35, y: 13.5 }, sortY: 14.1 },
      ...HALL_FIRES.map((b) => b.flame),
      { animation: 'flag-blue', at: { x: 30.6, y: 19.3 }, sortY: 23 },
    ],
    lights: [{ at: { x: 26.5, y: 17.4 }, light: { color: NORSE_LIGHTS.lantern, radius: 44 } }],
  },
};
