import type { SpriteSheet } from '../theme.js';

const NA = 'assets/ninja-adventure';
const character = (name: string): SpriteSheet => ({
  url: `${NA}/characters/${name}/SpriteSheet.png`,
  columns: 4, // direções
  rows: 7,
});
/** Arte própria (assets/custom), em quadros de 16x16. */
const custom = (name: string, columns = 1, rows = 1): SpriteSheet => ({
  url: `assets/custom/${name}.png`,
  columns,
  rows,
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
  water: { url: `${NA}/tilesets/TilesetWater.png`, columns: 28, rows: 17 },
  bed: { url: `${NA}/tilesets/tileset_bed.png`, columns: 14, rows: 12 },
  element: { url: `${NA}/tilesets/TilesetElement.png`, columns: 16, rows: 15 },
  boat: { url: `${NA}/vehicles/Boat.png`, columns: 5, rows: 2 },

  'char-volva': character('SorcererOrange'),
  'char-loki': character('Hunter'),
  'char-tyr': character('KnightGold'),
  'char-heimdall': character('Knight'),
  'char-freya': character('Woman'),
  'char-hodr': character('OldMan'),
  'char-baldr': character('Villager4'),
  'baldr-fallen': { url: `${NA}/characters/Villager4/Dead.png`, columns: 1, rows: 1 },
  // A casa de Hreidmar
  'char-fafnir': character('Lion'),
  'char-regin': character('OldMan2'),
  'char-lyngheid': character('Cavegirl2'),
  'char-andvari': character('Shaman'),
  'char-hreidmar': character('Master'),
  'hreidmar-fallen': { url: `${NA}/characters/Master/Dead.png`, columns: 1, rows: 1 },
  // O salão de Gunnar
  'char-brynhild': character('SorcererBlack'),
  'char-gunnar': character('FighterRed'),
  'char-hogni': character('FighterWhite'),
  'char-guttorm': character('Village6'),
  'char-gudrun': character('Princess'),
  'char-sigurd': character('Boy'),
  'sigurd-fallen': { url: `${NA}/characters/Boy/Dead.png`, columns: 1, rows: 1 },

  arrow: { url: `${NA}/items/Arrow.png`, columns: 1, rows: 1 },
  hammer: { url: `${NA}/items/Hammer.png`, columns: 1, rows: 1 },
  anvil: { url: `${NA}/items/Anvil.png`, columns: 1, rows: 1 },
  sword: { url: `${NA}/items/Sword.png`, frameWidth: 24, frameHeight: 24, columns: 1, rows: 1 },
  // Derivados do pacote / desenhados para este jogo (ver CREDITS.md).
  'branch-red-hair': custom('branch-red-hair'),
  gjallarhorn: custom('gjallarhorn'),
  'blood-pool': custom('blood-pool'),
  scales: custom('scales'),
  'bloody-cloth': custom('bloody-cloth'),
  'curse-rune': custom('curse-rune'),
  'gold-hoard': custom('gold-hoard', 2, 2),
  runestone: custom('runestone', 1, 2),
  longhouse: custom('longhouse', 4, 5),
  drakkar: custom('drakkar', 7, 4),
  shields: custom('shields', 2, 1),
  brazier: custom('brazier', 1, 2),
  'weapon-rack': custom('weapon-rack', 2, 2),

  fire: { url: `${NA}/fx/Fire.png`, frameWidth: 8, frameHeight: 12, columns: 12, rows: 1 },
  snowflake: { url: `${NA}/fx/Snow.png`, frameWidth: 8, frameHeight: 8, columns: 7, rows: 1 },
  flag: { url: `${NA}/fx/FlagRed.png`, columns: 4, rows: 1 },
  'flag-blue': { url: `${NA}/fx/FlagBlue.png`, columns: 4, rows: 1 },
};

export const norseCredits = [
  'Ninja Adventure Asset Pack, por Pixel-boy e AAA (pixel-boy.itch.io), licença CC0.',
  'Galho com fios ruivos, Gjallarhorn, drakkar, pedra rúnica, escudos, braseiro, suporte de armas, objetos das pistas, tesouro e casa comprida: feitos para este jogo a partir do mesmo estilo e paleta.',
];
