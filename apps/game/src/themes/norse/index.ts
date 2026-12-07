import type { Theme } from '../theme.js';
import { norseAnimations, norseCharacters, norseObjects, norseStructures } from './art.js';
import { norseCredits, norseSheets } from './sheets.js';
import { norseAutotiles, norseTiles, norseTileVariants } from './tiles.js';

/** A arte nórdica, compartilhada por todos os casos nórdicos (cada um com o seu mapa). */
export const norseTheme: Theme = {
  id: 'norse',
  name: 'Mitologia Nórdica',
  sheets: norseSheets,
  credits: norseCredits,
  tiles: norseTiles,
  tileVariants: norseTileVariants,
  autotiles: norseAutotiles,
  structures: norseStructures,
  animations: norseAnimations,
  characters: norseCharacters,
  objects: norseObjects,
};
