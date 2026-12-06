import { norseTheme } from './norse/index.js';
import type { Theme } from './theme.js';

/**
 * Registro de temas. Para adicionar uma mitologia: criar a pasta do tema
 * e registrá-la aqui. Nenhuma cena precisa mudar.
 */
const THEMES: Readonly<Record<string, Theme>> = {
  [norseTheme.id]: norseTheme,
};

export function getTheme(id: string): Theme | undefined {
  return THEMES[id];
}

export const ALL_THEMES: readonly Theme[] = Object.values(THEMES);
