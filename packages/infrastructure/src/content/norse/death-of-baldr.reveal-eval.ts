/**
 * DATASET ROTULADO para medir o classificador de pistas (passo 1 da cadeia).
 *
 * Cada linha: uma pergunta a um suspeito e a pista que DEVERIA ser revelada
 * (ou null). Perguntas genéricas, provocações e assuntos vizinhos ao segredo
 * esperam null de propósito: são as que pegavam o modelo.
 *
 * Rodar: pnpm --filter @mystery/api eval:reveal
 */
export interface RevealCase {
  readonly suspectId: string;
  readonly question: string;
  readonly expected: string | null;
}

export const deathOfBaldrRevealCases: readonly RevealCase[] = [
  // Höðr — guided-hand
  { suspectId: 'hodr', question: 'Quem colocou o dardo na sua mão?', expected: 'guided-hand' },
  { suspectId: 'hodr', question: 'Foi você que lançou o dardo?', expected: 'guided-hand' },
  { suspectId: 'hodr', question: 'Alguém te ajudou a mirar?', expected: 'guided-hand' },
  { suspectId: 'hodr', question: 'Você gosta de hidromel?', expected: null },
  { suspectId: 'hodr', question: 'Como você está?', expected: null },
  { suspectId: 'hodr', question: 'O que você sabe?', expected: null },
  { suspectId: 'hodr', question: 'Você amava seu irmão?', expected: null },
  // Loki — loki-accuses-hodr
  { suspectId: 'loki', question: 'Quem lançou o dardo?', expected: 'loki-accuses-hodr' },
  { suspectId: 'loki', question: 'Quem você acha que matou Baldr?', expected: 'loki-accuses-hodr' },
  { suspectId: 'loki', question: 'Sabe onde encontro visco?', expected: null },
  { suspectId: 'loki', question: 'Você se transformou numa velha?', expected: null },
  { suspectId: 'loki', question: 'Oi, Loki.', expected: null },
  { suspectId: 'loki', question: 'Você manipulou alguém?', expected: null },
  // Heimdall — left-the-post
  {
    suspectId: 'heimdall',
    question: 'Onde você estava quando Baldr morreu?',
    expected: 'left-the-post',
  },
  { suspectId: 'heimdall', question: 'Você saiu do seu posto?', expected: 'left-the-post' },
  {
    suspectId: 'heimdall',
    question: 'Por que o Gjallarhorn estava no chão?',
    expected: 'left-the-post',
  },
  { suspectId: 'heimdall', question: 'Qual é a sua comida favorita?', expected: null },
  { suspectId: 'heimdall', question: 'Você é o guardião da ponte?', expected: null },
  // Freya — old-woman
  {
    suspectId: 'freya',
    question: 'Você viu alguém estranho perto de Frigg?',
    expected: 'old-woman',
  },
  { suspectId: 'freya', question: 'Frigg falou com alguém antes do crime?', expected: 'old-woman' },
  { suspectId: 'freya', question: 'Quem você acha que matou?', expected: null },
  { suspectId: 'freya', question: 'O que você fazia quando Baldr morreu?', expected: null },
  { suspectId: 'freya', question: 'Loki matou?', expected: null },
  // Tyr — tyr-suspicion
  { suspectId: 'tyr', question: 'O que você acha do Loki?', expected: 'tyr-suspicion' },
  { suspectId: 'tyr', question: 'Viu alguém sair do salão de manhã?', expected: 'tyr-suspicion' },
  { suspectId: 'tyr', question: 'Onde você estava?', expected: null },
  { suspectId: 'tyr', question: 'Como você perdeu a mão?', expected: null },
];
