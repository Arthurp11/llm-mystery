import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ALL_THEMES } from './index.js';
import type { SheetFrame } from './theme.js';

/** A pasta `public/` do jogo, de onde o navegador baixa as imagens. */
const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));

/** Largura e altura de um PNG, lidas do cabeçalho (o bloco IHDR, nos bytes 16 a 23). */
function pngSize(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/**
 * Testes da ARTE de todos os temas registrados. Um tema novo (ex.: egípcio)
 * passa por estas mesmas checagens automaticamente. Onde cada coisa fica é
 * assunto dos mapas (maps/maps.test.ts).
 */
describe.each(ALL_THEMES.map((t) => [t.id, t] as const))('tema "%s"', (_id, theme) => {
  /** Toda referência a um quadro de folha, com um nome para a mensagem de erro. */
  const frames: [string, SheetFrame][] = [
    ...Object.entries(theme.tiles).flatMap(([name, tile]) =>
      tile.layers.map((layer, i): [string, SheetFrame] => [`tile ${name}[${i}]`, layer]),
    ),
    ...Object.entries(theme.objects).map(([id, f]): [string, SheetFrame] => [`objeto ${id}`, f]),
    ...Object.entries(theme.characters).flatMap(([id, art]): [string, SheetFrame][] =>
      art.fallen ? [[`${id} caído`, art.fallen]] : [],
    ),
    ...Object.entries(theme.animations).flatMap(([name, a]) =>
      a.frames.map((frame): [string, SheetFrame] => [
        `animação ${name}`,
        { sheet: a.sheet, frame },
      ]),
    ),
  ];

  it('only references frames that exist in a declared sheet', () => {
    for (const [name, ref] of frames) {
      const sheet = theme.sheets[ref.sheet];
      expect(sheet, `${name}: folha "${ref.sheet}" não declarada`).toBeDefined();
      expect(Number.isInteger(ref.frame) && ref.frame >= 0, `${name}: quadro inválido`).toBe(true);
      expect(ref.frame, `${name}: quadro fora da folha`).toBeLessThan(sheet!.columns * sheet!.rows);
    }
  });

  it('builds variants and autotiles only from tiles that exist', () => {
    for (const [name, options] of Object.entries(theme.tileVariants ?? {})) {
      expect(theme.tiles, `variação de "${name}"`).toHaveProperty(name);
      for (const option of options)
        expect(theme.tiles, `variação "${option}"`).toHaveProperty(option);
    }
    for (const [name, auto] of Object.entries(theme.autotiles ?? {})) {
      const pieces = [
        name,
        ...Object.values(auto.edges),
        ...(auto.strips ? [...auto.strips.horizontal, ...auto.strips.vertical] : []),
        ...Object.values(auto.inner ?? {}),
      ];
      for (const piece of pieces) {
        expect(theme.tiles, `autotile "${name}": peça "${piece}"`).toHaveProperty(piece);
      }
    }
  });

  it('finds every sheet and portrait in public/, big enough for its frames', () => {
    for (const [id, sheet] of Object.entries(theme.sheets)) {
      const path = PUBLIC + sheet.url;
      expect(existsSync(path), `folha "${id}": ${sheet.url} não existe`).toBe(true);
      const { width, height } = pngSize(path);
      const needed = {
        width: sheet.columns * (sheet.frameWidth ?? 16),
        height: sheet.rows * (sheet.frameHeight ?? 16),
      };
      expect(width, `folha "${id}": largura`).toBeGreaterThanOrEqual(needed.width);
      expect(height, `folha "${id}": altura`).toBeGreaterThanOrEqual(needed.height);
    }
    for (const [id, art] of Object.entries(theme.characters)) {
      if (art.portrait) {
        expect(existsSync(PUBLIC + art.portrait), `retrato de "${id}"`).toBe(true);
      }
    }
  });

  it('cuts every structure inside its sheet', () => {
    for (const [name, s] of Object.entries(theme.structures)) {
      const sheet = theme.sheets[s.sheet];
      expect(sheet, `${name}: folha "${s.sheet}" não declarada`).toBeDefined();
      const column = s.frame % sheet!.columns;
      const row = Math.floor(s.frame / sheet!.columns);
      expect(column + s.width, `${name} passa da borda direita`).toBeLessThanOrEqual(
        sheet!.columns,
      );
      expect(row + s.height, `${name} passa da borda de baixo`).toBeLessThanOrEqual(sheet!.rows);
    }
  });

  it('gives every character a 4-direction walk sheet', () => {
    for (const [id, art] of Object.entries(theme.characters)) {
      const sheet = theme.sheets[art.walk];
      expect(sheet, `${id}: folha "${art.walk}" não declarada`).toBeDefined();
      expect(sheet!.columns, `${id}: a folha precisa de 4 colunas (direções)`).toBe(4);
      expect(sheet!.rows, `${id}: a folha precisa de 4+ linhas (passos)`).toBeGreaterThanOrEqual(4);
    }
  });

  it('has the player character', () => {
    expect(theme.characters).toHaveProperty('player');
  });

  it('credits the art', () => {
    expect(theme.credits.length).toBeGreaterThan(0);
  });
});
