import { ClueId } from '@mystery/domain';
import type { CaseScript } from '../../../dialogue/scripted-suspect-dialogue.js';

/**
 * Roteiro (sem IA) do caso "A Morte de Hreidmar": o plano B quando o LLM falha.
 *
 * Palavras-chave sem acento e em minúsculas. Pense nelas como "o assunto que
 * destrava a pista": o jogador precisa perguntar sobre a coisa certa.
 */
export const deathOfHreidmarScript: CaseScript = {
  fafnir: {
    fallbacks: [
      '*Fafnir cruza os braços* Já disse o que sabia. Pergunte a outro.',
      'O ouro é da família. Da MINHA família. Não se esqueça disso, völva.',
      'Meu pai está morto e você perde tempo comigo?',
    ],
    reveals: [
      {
        clueId: ClueId('fafnir-blames-curse'),
        keywords: ['maldicao', 'amaldic', 'quem', 'culpado', 'matou', 'andvari', 'assassin'],
        answer:
          'Foi a maldição! O anão jurou que o ouro traria a morte a quem o tivesse, e meu pai o tinha. ' +
          'Pergunte a Andvari. Ou a Regin, que babava por aquele ouro mais do que qualquer um.',
      },
    ],
  },
  regin: {
    fallbacks: [
      'Passei a vida dando forma ao ouro dos outros. Pergunte com a mesma precisão, völva.',
      '*Regin esfrega a fuligem das mãos* Brigar com o pai não é crime.',
      'Nesta casa, cada um só pensa no próprio quinhão.',
    ],
    reveals: [
      {
        clueId: ClueId('regin-at-night'),
        keywords: ['martelo', 'madrugada', 'noite', 'forja', 'bau', 'soleira', 'quarto', 'parte'],
        answer:
          '*range os dentes* ...Está bem. Fui ao quarto do meu pai de madrugada, com o martelo, para ' +
          'arrombar o baú e pegar o que era meu. Mas ele já estava morto. E quando passei pelo salão, ' +
          'o lugar de Fafnir junto ao fogo estava vazio. Fugi. O martelo caiu na porta.',
      },
    ],
  },
  lyngheid: {
    fallbacks: [
      '*Lyngheid baixa os olhos* Uma irmã não acusa os próprios irmãos.',
      'Esta casa nunca mais vai ser a mesma, völva.',
      'Eu cuido desta casa. Conheço cada canto dela... e cada silêncio.',
    ],
    reveals: [
      {
        clueId: ClueId('last-words'),
        keywords: ['ultim', 'palavra', 'disse', 'falou', 'respir', 'vivo', 'morrendo', 'grito'],
        answer:
          '*a voz falha* Quando cheguei, ele ainda respirava. Segurou minha mão e disse só: "meu ' +
          'próprio sangue...". Depois, mais nada. Não me peça para dizer qual dos meus irmãos, völva.',
      },
    ],
  },
  loki: {
    fallbacks: [
      'Eu? Paguei o resgate até o último fio de bigode. Que mais querem de mim?',
      'Maldições são como boatos, völva: ninguém sabe onde terminam.',
      'Ah, você acha que sabe de algo. Que adorável.',
    ],
    reveals: [
      {
        clueId: ClueId('loki-whisper'),
        keywords: ['fafnir', 'fogo', 'conversa', 'disse', 'falou', 'sussurr', 'piada', 'noite'],
        answer:
          'Ah, aquilo? Junto ao fogo, comentei com Fafnir que o pai dele nunca dividiria nem um anel. ' +
          'Uma piada! E ele ficou tão... pensativo. Não é culpa minha se as pessoas levam as piadas a sério.',
      },
    ],
  },
  andvari: {
    fallbacks: [
      'Meu ouro... meu anel... tudo levado por um deus de língua afiada!',
      '*Andvari resmunga* A maldição faz o trabalho dela. Eu não preciso fazer nada.',
      'Quem tem o ouro morre. Foi o que eu disse, e é o que vai acontecer.',
    ],
    reveals: [
      {
        clueId: ClueId('terror-helm'),
        keywords: ['escama', 'rio', 'pegada', 'madrugada', 'noite', 'viu', 'porta', 'anel'],
        answer:
          '*treme* Está bem, está bem! Subi o rio de madrugada para pegar de volta o meu anel. Mas na ' +
          'porta... saiu do quarto do rei uma figura enorme, com o elmo do terror. Senti tanto medo ' +
          'que me joguei no rio. Não peguei nada! Nada!',
      },
    ],
  },
};
