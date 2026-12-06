import type { SpriteSheet } from '../theme.js';

const NA = 'assets/ninja-adventure';
const character = (name: string): SpriteSheet => ({
  url: `${NA}/characters/${name}/SpriteSheet.png`,
  columns: 4, // direções
  rows: 7,
});

/**
 * Folhas do tema nórdico. Quase tudo vem do pacote "Ninja Adventure" (CC0).
 */
export const norseSheets: Record<string, SpriteSheet> = {
  floor: { url: `${NA}/tilesets/TilesetFloor.png`, columns: 22, rows: 26 },
  'floor-detail': { url: `${NA}/tilesets/TilesetFloorDetail.png`, columns: 16, rows: 5 },
  nature: { url: `${NA}/tilesets/TilesetNature.png`, columns: 24, rows: 21 },
  house: { url: `${NA}/tilesets/TilesetHouse.png`, columns: 33, rows: 23 },
  relief: { url: `${NA}/tilesets/TilesetRelief.png`, columns: 20, rows: 12 },
  camp: { url: `${NA}/tilesets/tileset_camp.png`, columns: 23, rows: 9 },

  'char-volva': character('SorcererOrange'),
  'char-loki': character('Hunter'),
  'char-tyr': character('KnightGold'),
  'char-heimdall': character('Knight'),
  'char-freya': character('Woman'),
  'char-hodr': character('OldMan'),
  'char-baldr': character('Villager4'),
  'baldr-fallen': { url: `${NA}/characters/Villager4/Dead.png`, columns: 1, rows: 1 },

  arrow: { url: `${NA}/items/Arrow.png`, columns: 1, rows: 1 },
  // Derivados do pacote / desenhados para este jogo (ver CREDITS.md).
  'branch-red-hair': { url: 'assets/custom/branch-red-hair.png', columns: 1, rows: 1 },
  gjallarhorn: { url: 'assets/custom/gjallarhorn.png', columns: 1, rows: 1 },

  fire: { url: `${NA}/fx/Fire.png`, frameWidth: 8, frameHeight: 12, columns: 12, rows: 1 },
  snowflake: { url: `${NA}/fx/Snow.png`, frameWidth: 8, frameHeight: 8, columns: 7, rows: 1 },
  flag: { url: `${NA}/fx/FlagRed.png`, columns: 4, rows: 1 },
};

export const norseCredits = [
  'Ninja Adventure Asset Pack, por Pixel-boy e AAA (pixel-boy.itch.io), licença CC0.',
  'Galho com fios ruivos e Gjallarhorn: feitos para este jogo a partir do mesmo estilo e paleta.',
];
