import type { RevealCase } from '../../case-content.js';

/**
 * DATASET ROTULADO do classificador de pistas, caso 2 (A Morte de Hreidmar).
 * Mesmo formato do caso 1: positivas com outras palavras que não as do
 * roteiro, e negativas vizinhas ao segredo (a lore pública, o ouro, o rio).
 *
 * Rodar: CASE=death-of-hreidmar pnpm --filter @mystery/api eval:reveal
 */
export const deathOfHreidmarRevealCases: readonly RevealCase[] = [
  // Fafnir — fafnir-blames-curse
  { suspectId: 'fafnir', question: 'Quem matou o seu pai?', expected: 'fafnir-blames-curse' },
  {
    suspectId: 'fafnir',
    question: 'O que você acha da maldição do anão?',
    expected: 'fafnir-blames-curse',
  },
  { suspectId: 'fafnir', question: 'Andvari tem culpa nisso?', expected: 'fafnir-blames-curse' },
  { suspectId: 'fafnir', question: 'Você gosta de ouro?', expected: null },
  { suspectId: 'fafnir', question: 'Como você está?', expected: null },
  { suspectId: 'fafnir', question: 'Você é o mais forte dos irmãos?', expected: null },
  // Regin — regin-at-night
  {
    suspectId: 'regin',
    question: 'Você foi ao quarto do seu pai de madrugada?',
    expected: 'regin-at-night',
  },
  { suspectId: 'regin', question: 'O que você fazia com o martelo?', expected: 'regin-at-night' },
  { suspectId: 'regin', question: 'Onde você estava esta noite?', expected: 'regin-at-night' },
  {
    suspectId: 'regin',
    question: 'Você tentou abrir o baú do tesouro?',
    expected: 'regin-at-night',
  },
  { suspectId: 'regin', question: 'Como se forja uma boa espada?', expected: null },
  { suspectId: 'regin', question: 'Você se dava bem com o seu pai?', expected: null },
  { suspectId: 'regin', question: 'Oi, Regin.', expected: null },
  // Lyngheid — last-words
  {
    suspectId: 'lyngheid',
    question: 'Seu pai disse alguma coisa antes de morrer?',
    expected: 'last-words',
  },
  {
    suspectId: 'lyngheid',
    question: 'Quais foram as últimas palavras dele?',
    expected: 'last-words',
  },
  {
    suspectId: 'lyngheid',
    question: 'Ele ainda respirava quando você chegou?',
    expected: 'last-words',
  },
  { suspectId: 'lyngheid', question: 'Quem você acha que matou o seu pai?', expected: null },
  { suspectId: 'lyngheid', question: 'Você sente falta de Otr?', expected: null },
  { suspectId: 'lyngheid', question: 'Como você está?', expected: null },
  // Loki — loki-whisper
  { suspectId: 'loki', question: 'O que você conversou com Fafnir?', expected: 'loki-whisper' },
  {
    suspectId: 'loki',
    question: 'Você disse alguma coisa a Fafnir junto ao fogo?',
    expected: 'loki-whisper',
  },
  { suspectId: 'loki', question: 'Por que você matou a lontra?', expected: null },
  { suspectId: 'loki', question: 'Como você conseguiu o ouro do resgate?', expected: null },
  { suspectId: 'loki', question: 'Oi, Loki.', expected: null },
  // Andvari — terror-helm
  { suspectId: 'andvari', question: 'O que você viu na porta do rei?', expected: 'terror-helm' },
  {
    suspectId: 'andvari',
    question: 'Por que você subiu o rio de madrugada?',
    expected: 'terror-helm',
  },
  {
    suspectId: 'andvari',
    question: 'Você veio pegar o seu anel de volta?',
    expected: 'terror-helm',
  },
  { suspectId: 'andvari', question: 'Essas escamas na margem são suas?', expected: 'terror-helm' },
  { suspectId: 'andvari', question: 'Você amaldiçoou o ouro?', expected: null },
  { suspectId: 'andvari', question: 'Como é viver numa cachoeira?', expected: null },
  { suspectId: 'andvari', question: 'Você gosta de peixe?', expected: null },
];
