import type { Animation, CharacterArt, SheetFrame, Structure } from '../theme.js';

/** Tronco de árvore 2x2: só a base bloqueia; a copa fica por cima do jogador. */
const TRUNK = { x: 0.6, y: 1.4, width: 0.8, height: 0.5 };
/** Base de um bosque/rochedo 4x3: a fileira de baixo. */
const CLUSTER = { x: 0.3, y: 1.8, width: 3.4, height: 1 };
/** Objeto pequeno de 1 tile apoiado no chão. */
const SMALL = { x: 0.1, y: 0.4, width: 0.8, height: 0.6 };

/**
 * Peças de cerca e paliçada (folha house). Juntas formam o "cômodo em corte":
 * a parede do fundo alta e as laterais e a frente baixas, para ver lá dentro.
 */
const wall = (frame: number, width = 1, height = 1, footprint = { x: 0, y: 0, width, height }) =>
  ({ sheet: 'house', frame, width, height, footprint }) satisfies Structure;

/**
 * Estruturas: recortes de vários tiles das folhas do pacote.
 * `frame` é o quadro do canto superior esquerdo (folha nature: 24 por linha,
 * house: 33, camp: 23).
 */
export const norseStructures: Record<string, Structure> = {
  'pine-snow': { sheet: 'nature', frame: 8, width: 2, height: 2, footprint: TRUNK },
  'pine-white': { sheet: 'nature', frame: 10, width: 2, height: 2, footprint: TRUNK },
  /** O carvalho do visco, sem folhas no inverno. */
  'oak-bare': { sheet: 'nature', frame: 4, width: 2, height: 2, footprint: TRUNK },
  /** Toco do galho cortado (a pista dos fios ruivos fica ao lado). */
  stump: {
    sheet: 'nature',
    frame: 196,
    width: 1,
    height: 1,
    footprint: { x: 0.2, y: 0.4, width: 0.6, height: 0.5 },
  },
  /** Valhalla: o salão de madeira com telhado em "A". */
  hall: {
    sheet: 'house',
    frame: 487,
    width: 4,
    height: 5,
    footprint: { x: 0, y: 2, width: 4, height: 3 },
  },
  banner: {
    sheet: 'house',
    frame: 682,
    width: 1,
    height: 2,
    footprint: { x: 0.3, y: 1.5, width: 0.4, height: 0.5 },
  },
  tent: {
    sheet: 'camp',
    frame: 4,
    width: 3,
    height: 3,
    footprint: { x: 0, y: 1, width: 3, height: 2 },
  },
  firepit: {
    sheet: 'camp',
    frame: 79,
    width: 2,
    height: 2,
    footprint: { x: 0.2, y: 0.3, width: 1.6, height: 1.5 },
  },
  'log-bench': {
    sheet: 'camp',
    frame: 161,
    width: 3,
    height: 1,
    footprint: { x: 0, y: 0.3, width: 3, height: 0.7 },
  },
  'stump-table': {
    sheet: 'camp',
    frame: 116,
    width: 2,
    height: 2,
    footprint: { x: 0.1, y: 0.5, width: 1.8, height: 1.4 },
  },
  barrel: {
    sheet: 'camp',
    frame: 167,
    width: 1,
    height: 2,
    footprint: { x: 0.1, y: 1, width: 0.8, height: 1 },
  },
  lantern: {
    sheet: 'camp',
    frame: 121,
    width: 1,
    height: 2,
    footprint: { x: 0.3, y: 1.5, width: 0.4, height: 0.5 },
  },
  /** Espeto de carne: o banquete da brincadeira dos deuses. */
  spit: {
    sheet: 'camp',
    frame: 77,
    width: 2,
    height: 2,
    footprint: { x: 0, y: 1, width: 2, height: 1 },
  },
  /** Pele estendida no chão, onde Baldr caiu. */
  pelt: { sheet: 'camp', frame: 123, width: 2, height: 2, flat: true },
  firewood: {
    sheet: 'camp',
    frame: 0,
    width: 2,
    height: 1,
    footprint: { x: 0, y: 0.3, width: 2, height: 0.7 },
  },

  /* ---------- Natureza sem neve (a casa de Hreidmar) ---------- */
  tree: { sheet: 'nature', frame: 16, width: 2, height: 2, footprint: TRUNK },
  'tree-b': { sheet: 'nature', frame: 18, width: 2, height: 2, footprint: TRUNK },
  'tree-roots': { sheet: 'nature', frame: 6, width: 2, height: 2, footprint: TRUNK },
  pine: { sheet: 'nature', frame: 2, width: 2, height: 2, footprint: TRUNK },
  /** Bosques e rochedos 4x3. */
  grove: { sheet: 'nature', frame: 52, width: 4, height: 3, footprint: CLUSTER },
  'pine-grove': { sheet: 'nature', frame: 48, width: 4, height: 3, footprint: CLUSTER },
  'snow-grove': { sheet: 'nature', frame: 124, width: 4, height: 3, footprint: CLUSTER },
  boulders: { sheet: 'nature', frame: 132, width: 4, height: 3, footprint: CLUSTER },
  'boulders-gray': { sheet: 'nature', frame: 136, width: 4, height: 3, footprint: CLUSTER },
  rock: {
    sheet: 'nature',
    frame: 205,
    width: 2,
    height: 2,
    footprint: { x: 0.1, y: 0.3, width: 1.8, height: 0.9 },
  },
  'rock-gray': {
    sheet: 'nature',
    frame: 208,
    width: 2,
    height: 2,
    footprint: { x: 0.1, y: 0.3, width: 1.8, height: 0.9 },
  },

  /* ---------- Construções vikings ---------- */
  /** Casa comprida de palha (montada com peças do pacote, ver CREDITS.md). */
  longhouse: {
    sheet: 'longhouse',
    frame: 0,
    width: 4,
    height: 5,
    footprint: { x: 0.1, y: 1.5, width: 3.8, height: 3.5 },
  },
  /** Cabana de turfa (casa de hóspedes, casas da aldeia). */
  hut: {
    sheet: 'house',
    frame: 267,
    width: 3,
    height: 2,
    footprint: { x: 0.1, y: 0.7, width: 2.8, height: 1.2 },
  },
  /** Galpão de madeira (o galpão dos barcos da aldeia de Gunnar). */
  shed: {
    sheet: 'house',
    frame: 264,
    width: 3,
    height: 2,
    footprint: { x: 0.1, y: 0.5, width: 2.8, height: 1.4 },
  },
  /** A forja de Regin (forno de pedra com chaminé), a bancada e a bigorna. */
  forge: {
    sheet: 'house',
    frame: 460,
    width: 2,
    height: 2,
    footprint: { x: 0.1, y: 0.6, width: 1.8, height: 1.4 },
  },
  workbench: {
    sheet: 'house',
    frame: 293,
    width: 2,
    height: 2,
    footprint: { x: 0, y: 0.6, width: 2, height: 1.2 },
  },
  anvil: { sheet: 'anvil', frame: 0, width: 1, height: 1, footprint: SMALL },
  'palisade-nw': wall(140, 1, 2),
  'palisade-ne': wall(141, 1, 2),
  palisade: wall(142, 1, 2),
  'rail-v': wall(209, 1, 1, { x: 0.3, y: 0, width: 0.4, height: 1 }),
  'rail-h': wall(242, 1, 1, { x: 0, y: 0.4, width: 1, height: 0.5 }),
  'rail-sw': wall(239, 1, 1, { x: 0.3, y: 0, width: 0.7, height: 0.9 }),
  'rail-se': wall(240, 1, 1, { x: 0, y: 0, width: 0.7, height: 0.9 }),
  /** Camas (rentes ao chão: o corpo fica deitado por cima). */
  'bed-red': {
    sheet: 'bed',
    frame: 42,
    width: 2,
    height: 3,
    flat: true,
    footprint: { x: 0.1, y: 0.2, width: 1.8, height: 2.6 },
  },
  'bed-blue': {
    sheet: 'bed',
    frame: 49,
    width: 2,
    height: 3,
    flat: true,
    footprint: { x: 0.1, y: 0.2, width: 1.8, height: 2.6 },
  },
  chest: { sheet: 'element', frame: 19, width: 1, height: 1, footprint: SMALL },
  crate: { sheet: 'element', frame: 6, width: 1, height: 1, footprint: SMALL },
  table: {
    sheet: 'element',
    frame: 27,
    width: 3,
    height: 1,
    footprint: { x: 0, y: 0.2, width: 3, height: 0.8 },
  },
  /** Varal de secar peixe e roupa no varal (a aldeia de Gunnar). */
  'drying-rack': {
    sheet: 'element',
    frame: 43,
    width: 3,
    height: 2,
    footprint: { x: 0.1, y: 1, width: 2.8, height: 0.8 },
  },
  clothesline: {
    sheet: 'element',
    frame: 46,
    width: 2,
    height: 2,
    footprint: { x: 0, y: 1.3, width: 2, height: 0.5 },
  },
  cart: {
    sheet: 'element',
    frame: 48,
    width: 2,
    height: 2,
    footprint: { x: 0.1, y: 0.6, width: 1.8, height: 1.2 },
  },
  /** O ouro de Andvari, pago pela morte de Otr. */
  'gold-hoard': {
    sheet: 'gold-hoard',
    frame: 0,
    width: 2,
    height: 2,
    footprint: { x: 0.1, y: 0.9, width: 1.8, height: 1 },
  },
  /** Pedra rúnica pintada (arte própria). */
  runestone: {
    sheet: 'runestone',
    frame: 0,
    width: 1,
    height: 2,
    footprint: { x: 0.15, y: 1.2, width: 0.7, height: 0.7 },
  },
  /** Escudos redondos pendurados (na paliçada, no salão): sem pegada. */
  'shield-red': { sheet: 'shields', frame: 0, width: 1, height: 1 },
  'shield-blue': { sheet: 'shields', frame: 1, width: 1, height: 1 },
  /** Braseiro de ferro (o fogo animado vai por cima, no mapa). */
  brazier: {
    sheet: 'brazier',
    frame: 0,
    width: 1,
    height: 2,
    footprint: { x: 0.15, y: 1.2, width: 0.7, height: 0.7 },
  },
  'weapon-rack': {
    sheet: 'weapon-rack',
    frame: 0,
    width: 2,
    height: 2,
    footprint: { x: 0.1, y: 1.3, width: 1.8, height: 0.6 },
  },
  /** Barcos ficam na água (que já é sólida): sem pegada. */
  drakkar: { sheet: 'drakkar', frame: 0, width: 7, height: 4 },
  rowboat: { sheet: 'boat', frame: 0, width: 5, height: 2 },
};

export const norseAnimations: Record<string, Animation> = {
  // Quadros 1→7→1 da chama: cresce e encolhe sem "pulo" no fim do ciclo.
  fire: { sheet: 'fire', frames: [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2], frameRate: 12 },
  flag: { sheet: 'flag', frames: [0, 1, 2, 3], frameRate: 6 },
  'flag-blue': { sheet: 'flag-blue', frames: [0, 1, 2, 3], frameRate: 6 },
};

const portrait = (name: string) => `assets/ninja-adventure/characters/${name}/Faceset.png`;

/**
 * Elenco. A escolha segue a história: Loki é o ÚNICO ruivo (a pista dos fios
 * ruivos aponta para ele), Tyr tem o elmo com chifres, Heimdall é o guardião
 * de armadura e Höðr, o deus cego, aparece de olhos fechados no retrato.
 * Alguns foram repintados para parecerem mais vikings (detalhes em CREDITS.md).
 */
export const norseCharacters: Record<string, CharacterArt> = {
  player: { walk: 'char-volva', portrait: portrait('SorcererOrange') }, // cabelo prateado, manto azul
  loki: { walk: 'char-loki', portrait: portrait('Hunter') }, // bandana removida (ver CREDITS.md)
  tyr: { walk: 'char-tyr', portrait: portrait('KnightGold') },
  heimdall: { walk: 'char-heimdall', portrait: portrait('Knight') },
  freya: { walk: 'char-freya', portrait: portrait('Woman') }, // vestido verde (ver CREDITS.md)
  hodr: { walk: 'char-hodr', portrait: portrait('OldMan') }, // repintado como viking (ver CREDITS.md)
  baldr: { walk: 'char-baldr', fallen: { sheet: 'baldr-fallen', frame: 0 } }, // túnica clara e barba dourada

  // A casa de Hreidmar (Loki é o mesmo de cima). Todos repintados como vikings (ver CREDITS.md).
  fafnir: { walk: 'char-fafnir', portrait: portrait('Lion') },
  regin: { walk: 'char-regin', portrait: portrait('OldMan2') },
  lyngheid: { walk: 'char-lyngheid', portrait: portrait('Cavegirl2') },
  andvari: { walk: 'char-andvari', portrait: portrait('Shaman') },
  hreidmar: { walk: 'char-hreidmar', fallen: { sheet: 'hreidmar-fallen', frame: 0 } },

  // O salão de Gunnar, também repintados.
  brynhild: { walk: 'char-brynhild', portrait: portrait('SorcererBlack') },
  gunnar: { walk: 'char-gunnar', portrait: portrait('FighterRed') },
  hogni: { walk: 'char-hogni', portrait: portrait('FighterWhite') },
  guttorm: { walk: 'char-guttorm', portrait: portrait('Village6') },
  gudrun: { walk: 'char-gudrun', portrait: portrait('Princess') },
  sigurd: { walk: 'char-sigurd', fallen: { sheet: 'sigurd-fallen', frame: 0 } },
};

/**
 * Objetos de cena, por nome. Cada mapa de caso liga uma pista a um deles
 * (ex.: a pista "mistletoe-dart" de Baldr usa o objeto "dart").
 */
export const norseObjects: Record<string, SheetFrame> = {
  dart: { sheet: 'arrow', frame: 0 }, // um dardo de visco
  'red-hair-branch': { sheet: 'branch-red-hair', frame: 0 }, // fios ruivos num galho de carvalho cortado
  gjallarhorn: { sheet: 'gjallarhorn', frame: 0 }, // o chifre de Heimdall
  'blood-pool': { sheet: 'blood-pool', frame: 0 },
  hammer: { sheet: 'hammer', frame: 0 }, // o martelo de ferreiro de Regin
  scales: { sheet: 'scales', frame: 0 }, // escamas de lúcio (Andvari)
  gram: { sheet: 'sword', frame: 0 }, // a espada de Sigurd
  'bloody-cloth': { sheet: 'bloody-cloth', frame: 0 },
  'curse-rune': { sheet: 'curse-rune', frame: 0 },
};

/** Cores de luz usadas pelos mapas nórdicos. */
export const NORSE_LIGHTS = {
  fire: 0xff8a3a,
  lantern: 0xffc46b,
  forge: 0xff6a2a,
} as const;
