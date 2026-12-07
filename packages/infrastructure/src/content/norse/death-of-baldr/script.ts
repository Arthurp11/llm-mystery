import { ClueId } from '@mystery/domain';
import type { CaseScript } from '../../../dialogue/scripted-suspect-dialogue.js';

/**
 * Roteiro (sem IA) do caso "A Morte de Baldr".
 * Usado pelo ScriptedSuspectDialogue até a Fase 3 e, depois, em testes.
 *
 * Palavras-chave sem acento e em minúsculas. Pense nelas como "o assunto que
 * destrava a pista": o jogador precisa perguntar sobre a coisa certa.
 */
export const deathOfBaldrScript: CaseScript = {
  loki: {
    fallbacks: [
      'Eu? Suspeito? Que surpresa... sempre o Loki, não é, völva?',
      'Pergunte o que quiser. Mas escolha bem: o tempo antes do Ragnarök é curto.',
      'Ah, você acha que sabe de algo. Que adorável.',
    ],
    reveals: [
      {
        clueId: ClueId('loki-accuses-hodr'),
        keywords: ['dardo', 'quem', 'culpado', 'matou', 'lancou', 'jogou', 'atirou'],
        answer:
          'Ora, todos viram! Foi Höðr quem lançou o dardo. O pobre cego... ' +
          'Por que perder tempo comigo quando o culpado está tão à vista?',
      },
    ],
  },
  hodr: {
    fallbacks: [
      '*Höðr abaixa a cabeça* Eu só queria participar da brincadeira, como os outros...',
      'Meu irmão... Baldr era a luz de Asgard. E agora está escuro, mesmo para mim.',
      'Não consigo ver, völva. Só ouço. E desde aquele dia só ouço choro.',
    ],
    reveals: [
      {
        clueId: ClueId('guided-hand'),
        keywords: [
          'dardo',
          'lancou',
          'jogou',
          'atirou',
          'mao',
          'braco',
          'galho',
          'ramo',
          'cego',
          'ajudou',
          'voz',
        ],
        answer:
          '*a voz treme* Fui eu... fui eu que lancei. Mas eu não sabia! Alguém colocou um ramo na ' +
          'minha mão e guiou meu braço. Disse que era só mais uma brincadeira. Uma voz suave, ' +
          'conhecida... mas não consigo lembrar de quem.',
      },
    ],
  },
  heimdall: {
    fallbacks: [
      'Eu guardo a Bifröst. Ouço a grama crescer e a lã nas ovelhas. Nada me escapa.',
      'Sua pergunta é imprecisa, völva. Seja específica.',
      'Odin confia na minha vigilância. Você deveria fazer o mesmo.',
    ],
    reveals: [
      {
        clueId: ClueId('left-the-post'),
        keywords: ['posto', 'bifrost', 'ponte', 'chifre', 'gjallarhorn', 'onde', 'vigia', 'viu'],
        answer:
          '*silêncio longo* ...Está bem. Deixei a Bifröst por alguns minutos para assistir à ' +
          'brincadeira. Todos estavam lá, e eu também quis ver. Quando voltei os olhos para Höðr, ' +
          'o dardo já estava no ar. Não vi quem se aproximou dele. Não conte a Odin.',
      },
    ],
  },
  freya: {
    fallbacks: [
      'Cada palavra minha tem um preço, völva. Pergunte com cuidado.',
      'Asgard está de luto, e mesmo assim todos fingem que nada mudou.',
      'Eu observo mais do que falo. É assim que sobrevivo entre os deuses.',
    ],
    reveals: [
      {
        clueId: ClueId('old-woman'),
        keywords: [
          'frigg',
          'juramento',
          'jurou',
          'visco',
          'velha',
          'estranh',
          'desconhecid',
          'segredo',
        ],
        answer:
          'Dias antes, vi Frigg conversando com uma velha que eu nunca tinha visto em Asgard. ' +
          'Riam juntas, como amigas. Não dei importância... agora não paro de pensar nisso. ' +
          'Quem em Asgard consegue mudar de forma?',
      },
    ],
  },
  tyr: {
    fallbacks: [
      'Fale direto, völva. Não tenho paciência para rodeios.',
      'Sou o deus da justiça. Quero o culpado tanto quanto você.',
      'Perdi uma mão por confiar em quem não devia. Não cometo esse erro duas vezes.',
    ],
    reveals: [
      {
        clueId: ClueId('tyr-suspicion'),
        keywords: ['loki', 'manha', 'bosque', 'saiu', 'suspeit', 'desconfi', 'oeste'],
        answer:
          'Na manhã do crime, vi Loki saindo do salão em direção ao bosque oeste, onde cresce o ' +
          'visco. Sozinho. Não tenho provas de mais nada... mas Loki nunca vai a lugar algum sem motivo.',
      },
    ],
  },
};
