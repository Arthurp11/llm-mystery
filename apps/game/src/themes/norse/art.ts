import type { Animation, CharacterArt, SheetFrame, Structure } from '../theme.js';

/** Tronco de árvore 2x2: só a base bloqueia; a copa fica por cima do jogador. */
const TRUNK = { x: 0.6, y: 1.4, width: 0.8, height: 0.5 };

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
};

export const norseAnimations: Record<string, Animation> = {
  // Quadros 1→7→1 da chama: cresce e encolhe sem "pulo" no fim do ciclo.
  fire: { sheet: 'fire', frames: [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2], frameRate: 12 },
  flag: { sheet: 'flag', frames: [0, 1, 2, 3], frameRate: 6 },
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
};

/** Objetos examináveis, fiéis ao texto de cada pista. A chave é o id da pista na API. */
export const norseObjects: Record<string, SheetFrame> = {
  'mistletoe-dart': { sheet: 'arrow', frame: 0 }, // "o dardo que matou Baldr"
  'red-hair': { sheet: 'branch-red-hair', frame: 0 }, // "fios ruivos presos num galho de carvalho cortado"
  'empty-post': { sheet: 'gjallarhorn', frame: 0 }, // "o chifre Gjallarhorn largado no chão"
};
