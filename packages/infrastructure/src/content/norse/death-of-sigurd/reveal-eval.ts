import type { RevealCase } from '../../case-content.js';

/**
 * DATASET ROTULADO do classificador de pistas, caso 3 (A Morte de Sigurd).
 * Mesmo formato do caso 1: positivas com outras palavras que não as do
 * roteiro, e negativas vizinhas ao segredo (a lore pública, o muro de fogo).
 *
 * Rodar: CASE=death-of-sigurd pnpm --filter @mystery/api eval:reveal
 */
export const deathOfSigurdRevealCases: readonly RevealCase[] = [
  // Brynhild — brynhild-demand
  {
    suspectId: 'brynhild',
    question: 'Foi você que riscou as runas na pedra?',
    expected: 'brynhild-demand',
  },
  {
    suspectId: 'brynhild',
    question: 'Você pediu a Gunnar que matasse Sigurd?',
    expected: 'brynhild-demand',
  },
  { suspectId: 'brynhild', question: 'Você queria vingança?', expected: 'brynhild-demand' },
  { suspectId: 'brynhild', question: 'Como era o muro de fogo?', expected: null },
  { suspectId: 'brynhild', question: 'Você é uma valquíria?', expected: null },
  { suspectId: 'brynhild', question: 'Como você está?', expected: null },
  // Gunnar — gunnar-oath
  {
    suspectId: 'gunnar',
    question: 'Você prometeu alguma coisa a Brynhild?',
    expected: 'gunnar-oath',
  },
  {
    suspectId: 'gunnar',
    question: 'Você e Sigurd fizeram algum juramento?',
    expected: 'gunnar-oath',
  },
  {
    suspectId: 'gunnar',
    question: 'Por que você mesmo não ergueu a mão contra ele?',
    expected: 'gunnar-oath',
  },
  { suspectId: 'gunnar', question: 'Seu cavalo atravessou o fogo?', expected: null },
  { suspectId: 'gunnar', question: 'Quem é o seu pai?', expected: null },
  { suspectId: 'gunnar', question: 'Oi, rei Gunnar.', expected: null },
  // Högni — hogni-gold
  {
    suspectId: 'hogni',
    question: 'O que o seu irmão caçula fez no banquete?',
    expected: 'hogni-gold',
  },
  {
    suspectId: 'hogni',
    question: 'Alguém perguntou pelo tesouro de Sigurd?',
    expected: 'hogni-gold',
  },
  { suspectId: 'hogni', question: 'Guttorm queria alguma coisa?', expected: 'hogni-gold' },
  { suspectId: 'hogni', question: 'Você sabe lutar com espada?', expected: null },
  { suspectId: 'hogni', question: 'Quem é Grimhild?', expected: null },
  { suspectId: 'hogni', question: 'Como você está?', expected: null },
  // Guttorm — guttorm-blames-brynhild
  {
    suspectId: 'guttorm',
    question: 'Quem você acha que matou Sigurd?',
    expected: 'guttorm-blames-brynhild',
  },
  {
    suspectId: 'guttorm',
    question: 'Você desconfia de alguém?',
    expected: 'guttorm-blames-brynhild',
  },
  { suspectId: 'guttorm', question: 'Onde fica o galpão dos barcos?', expected: null },
  { suspectId: 'guttorm', question: 'Você gosta de navegar?', expected: null },
  { suspectId: 'guttorm', question: 'Oi, Guttorm.', expected: null },
  // Gudrun — fleeing-shadow
  { suspectId: 'gudrun', question: 'Você viu quem fugiu do quarto?', expected: 'fleeing-shadow' },
  {
    suspectId: 'gudrun',
    question: 'O que aconteceu quando você acordou?',
    expected: 'fleeing-shadow',
  },
  {
    suspectId: 'gudrun',
    question: 'Por que Gram estava cravada na porta?',
    expected: 'fleeing-shadow',
  },
  { suspectId: 'gudrun', question: 'O que você disse a Brynhild no rio?', expected: null },
  { suspectId: 'gudrun', question: 'Como Sigurd matou o dragão?', expected: null },
  { suspectId: 'gudrun', question: 'Como você está?', expected: null },
];
