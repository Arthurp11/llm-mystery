import type { Scene } from 'phaser';
import type { CaseMap } from '../maps/case-map.js';
import type { Theme } from '../themes/theme.js';
import { resolveGround } from './autotile.js';
import { seededRandom } from './random.js';

/**
 * Ponte entre o TEMA e o Phaser.
 *
 * 1. `loadThemeSheets` baixa as folhas de sprites (PNG) do tema.
 * 2. `createThemeTextures` prepara o que as cenas usam:
 *    - um TILESET único com os tiles do chão (cada tile pode empilhar quadros);
 *    - um quadro nomeado para cada ESTRUTURA (recorte de vários tiles da folha);
 *    - as animações de caminhada (4 direções) e as animações do cenário;
 *    - os efeitos gerados por código (sombra e brilho de luz).
 * Tudo acontece uma vez, no boot; depois o Phaser trata como imagens comuns.
 */
export const TILE_SIZE = 16;
const T = TILE_SIZE;

/** Ordem das colunas na folha de caminhada dos personagens. */
export const DIRECTIONS = ['down', 'up', 'left', 'right'] as const;
export type Direction = (typeof DIRECTIONS)[number];
const WALK_FRAMES = 4;

export const textureKeys = {
  sheet: (themeId: string, sheetId: string) => `${themeId}:sheet:${sheetId}`,
  tiles: (themeId: string) => `${themeId}:tiles`,
  structureFrame: (name: string) => `structure:${name}`,
  walk: (themeId: string, characterId: string, direction: Direction) =>
    `${themeId}:walk:${characterId}:${direction}`,
  animation: (themeId: string, name: string) => `${themeId}:anim:${name}`,
  shadow: 'fx:shadow',
  glow: 'fx:glow',
};

/** Quadro "parado" olhando para uma direção (1ª linha da folha de caminhada). */
export const idleFrame = (direction: Direction) => DIRECTIONS.indexOf(direction);

/** Baixa as folhas do tema. Rejeita se alguma imagem não puder ser carregada. */
export function loadThemeSheets(scene: Scene, theme: Theme): Promise<void> {
  const missing = Object.entries(theme.sheets).filter(
    ([id]) => !scene.textures.exists(textureKeys.sheet(theme.id, id)),
  );
  if (missing.length === 0) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const failed: string[] = [];
    const onError = (file: { key: string }) => failed.push(file.key);
    scene.load.on('loaderror', onError);
    scene.load.once('complete', () => {
      scene.load.off('loaderror', onError);
      if (failed.length > 0) reject(new Error(`Falha ao carregar: ${failed.join(', ')}`));
      else resolve();
    });
    for (const [id, sheet] of missing) {
      scene.load.spritesheet(textureKeys.sheet(theme.id, id), sheet.url, {
        frameWidth: sheet.frameWidth ?? T,
        frameHeight: sheet.frameHeight ?? T,
      });
    }
    scene.load.start();
  });
}

/** Cria um canvas-textura, deixa a função pintar e registra no Phaser. */
function canvasTexture(
  scene: Scene,
  key: string,
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): void {
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) throw new Error(`Não foi possível criar a textura ${key}`);
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  paint(ctx);
  texture.refresh();
}

/** Tileset: todos os tiles do chão numa faixa só, cada um com suas camadas empilhadas. */
function createTileset(scene: Scene, theme: Theme): void {
  const key = textureKeys.tiles(theme.id);
  if (scene.textures.exists(key)) return;
  const tiles = Object.values(theme.tiles);
  canvasTexture(scene, key, tiles.length * T, T, (ctx) => {
    tiles.forEach((tile, i) => {
      if (tile.fill) {
        ctx.fillStyle = tile.fill;
        ctx.fillRect(i * T, 0, T, T);
      }
      tile.paint?.(ctx, i * T, 0, seededRandom(1000 + i));
      for (const layer of tile.layers) {
        const frame = scene.textures.get(textureKeys.sheet(theme.id, layer.sheet)).get(layer.frame);
        const image = frame.source.image as CanvasImageSource;
        ctx.drawImage(image, frame.cutX, frame.cutY, T, T, i * T, 0, T, T);
      }
    });
  });
}

/** Estrutura = um recorte retangular da folha, registrado como um quadro nomeado. */
function createStructureFrames(scene: Scene, theme: Theme): void {
  for (const [name, s] of Object.entries(theme.structures)) {
    const texture = scene.textures.get(textureKeys.sheet(theme.id, s.sheet));
    const frameName = textureKeys.structureFrame(name);
    if (texture.has(frameName)) continue;
    const corner = texture.get(s.frame);
    texture.add(frameName, 0, corner.cutX, corner.cutY, s.width * T, s.height * T);
  }
}

function createAnimations(scene: Scene, theme: Theme): void {
  // Caminhada: para cada direção (coluna), os 4 quadros da coluna, de cima para baixo.
  for (const [id, art] of Object.entries(theme.characters)) {
    const sheet = textureKeys.sheet(theme.id, art.walk);
    DIRECTIONS.forEach((direction, column) => {
      const key = textureKeys.walk(theme.id, id, direction);
      if (scene.anims.exists(key)) return;
      scene.anims.create({
        key,
        frames: Array.from({ length: WALK_FRAMES }, (_, row) => ({
          key: sheet,
          frame: row * DIRECTIONS.length + column,
        })),
        frameRate: 8,
        repeat: -1,
      });
    });
  }
  for (const [name, anim] of Object.entries(theme.animations)) {
    const key = textureKeys.animation(theme.id, name);
    if (scene.anims.exists(key)) continue;
    const sheet = textureKeys.sheet(theme.id, anim.sheet);
    scene.anims.create({
      key,
      frames: anim.frames.map((frame) => ({ key: sheet, frame })),
      frameRate: anim.frameRate,
      repeat: -1,
    });
  }
}

/** Texturas de efeito usadas por todos os temas: sombra e brilho de luz. */
function createEffects(scene: Scene): void {
  if (!scene.textures.exists(textureKeys.shadow)) {
    canvasTexture(scene, textureKeys.shadow, 12, 4, (ctx) => {
      ctx.fillStyle = 'rgba(20, 27, 27, 0.25)';
      ctx.fillRect(2, 0, 8, 4);
      ctx.fillRect(0, 1, 12, 2);
    });
  }
  if (!scene.textures.exists(textureKeys.glow)) {
    // Gradiente radial branco → transparente. Cada luz pinta (tint) com a sua cor.
    canvasTexture(scene, textureKeys.glow, 128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
  }
}

/** Prepara tudo de um tema. Requer as folhas já carregadas (`loadThemeSheets`). */
export function createThemeTextures(scene: Scene, theme: Theme): void {
  createEffects(scene);
  createTileset(scene, theme);
  createStructureFrames(scene, theme);
  createAnimations(scene, theme);
}

/** Hash simples e determinístico de uma posição (mesma posição = mesmo número). */
function positionHash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Converte o chão de um mapa (texto) numa matriz de índices de tile (para o
 * Tilemap): primeiro as bordas automáticas (autotile), depois as variações
 * do miolo (ex.: neve com tufo), escolhidas pela posição.
 */
export function tileIndexMatrix(
  theme: Theme,
  ground: CaseMap['ground'],
): { data: number[][]; solid: number[] } {
  const names = Object.keys(theme.tiles);
  const indexOf = new Map(names.map((name, i) => [name, i]));
  const variants = theme.tileVariants ?? {};

  const data = resolveGround(ground, theme.autotiles).map((row, y) =>
    row.map((base, x) => {
      const options = variants[base];
      const name = options ? options[positionHash(x, y) % options.length]! : base;
      return indexOf.get(name) ?? 0;
    }),
  );
  const solid = names.flatMap((name, i) => (theme.tiles[name]!.solid ? [i] : []));
  return { data, solid };
}
