import { ClueId } from '@mystery/domain';
import type { CaseScript } from '../../../dialogue/scripted-suspect-dialogue.js';

/**
 * Roteiro (sem IA) do caso "A Morte de Sigurd": o plano B quando o LLM falha.
 *
 * Palavras-chave sem acento e em minúsculas. Pense nelas como "o assunto que
 * destrava a pista": o jogador precisa perguntar sobre a coisa certa.
 */
export const deathOfSigurdScript: CaseScript = {
  brynhild: {
    fallbacks: [
      'Não abaixo os olhos para ninguém, völva. Nem para você.',
      'Fui enganada diante de todos. Isso não se esquece.',
      '*Brynhild sorri, fria* Pergunte o que quiser. Não tenho medo da verdade.',
    ],
    reveals: [
      {
        clueId: ClueId('brynhild-demand'),
        keywords: ['runa', 'pedra', 'maldicao', 'gunnar', 'vinganca', 'exigiu', 'pediu', 'jurou'],
        answer:
          '*ergue o queixo* Sim, fui eu que risquei a maldição naquela pedra. E sim, exigi de Gunnar a ' +
          'morte de Sigurd: ele me enganou. Mas uma valquíria mata de frente, à luz do dia. Eu não saí ' +
          'do meu quarto. Pergunte ao meu marido o que ele fez com o meu pedido.',
      },
    ],
  },
  gunnar: {
    fallbacks: [
      'Sou o rei desta aldeia. Fale com o respeito que isso exige.',
      '*Gunnar desvia o olhar* Sigurd era como um irmão para mim.',
      'Minha esposa fala demais quando está com raiva. Todos sabem disso.',
    ],
    reveals: [
      {
        clueId: ClueId('gunnar-oath'),
        keywords: [
          'juramento',
          'jurou',
          'jurado',
          'promet',
          'brynhild',
          'pedido',
          'honra',
          'palavra',
        ],
        answer:
          '*suspira* Brynhild exigiu a morte de Sigurd, e eu... prometi que daria um jeito. Mas Högni ' +
          'e eu juramos irmandade de sangue com ele. Não podíamos erguer a mão contra Sigurd. Só um de ' +
          'nós não fez esse juramento: Guttorm, o caçula.',
      },
    ],
  },
  hogni: {
    fallbacks: [
      'Pergunte direito, völva, e eu respondo direito.',
      'Avisei meu irmão para não dar ouvidos à raiva de Brynhild.',
      'Quem quebra a palavra perde a honra. E sem honra, um homem não vale nada.',
    ],
    reveals: [
      {
        clueId: ClueId('hogni-gold'),
        keywords: [
          'guttorm',
          'cacula',
          'banquete',
          'ouro',
          'fafnir',
          'drakkar',
          'tesouro',
          'irmao',
        ],
        answer:
          'No banquete, Guttorm passou a noite perguntando onde Sigurd guardava o ouro de Fafnir. ' +
          'Falava em ter um drakkar só dele, em fama própria. Achei que era o hidromel falando. ' +
          'Agora não sei mais.',
      },
    ],
  },
  guttorm: {
    fallbacks: [
      'Eu? Passei a noite com o drakkar. Pergunte a quem tinha motivo!',
      '*Guttorm ajeita a capa* Um dia vão cantar o meu nome nos salões, você vai ver.',
      'Todo mundo me trata como criança nesta aldeia.',
    ],
    reveals: [
      {
        clueId: ClueId('guttorm-blames-brynhild'),
        keywords: ['quem', 'culpado', 'matou', 'assassin', 'brynhild', 'suspeit'],
        answer:
          'Foi Brynhild, é óbvio! Todos a ouviram jurar a morte de Sigurd. Por que está perdendo ' +
          'tempo comigo?',
      },
    ],
  },
  gudrun: {
    fallbacks: [
      '*Gudrun enxuga os olhos* Ele era o maior herói de Midgard. E morreu na cama.',
      'Brynhild nunca me perdoou pelo que eu disse no rio.',
      'Esta família já perdeu demais, völva.',
    ],
    reveals: [
      {
        clueId: ClueId('fleeing-shadow'),
        keywords: [
          'viu',
          'acordou',
          'vulto',
          'porta',
          'gram',
          'espada',
          'escuro',
          'fugiu',
          'noite',
        ],
        answer:
          '*a voz falha* Acordei com Sigurd gritando. Ele arrancou Gram e a atirou na porta. Vi um ' +
          'vulto magro, de rapaz, fugir curvado, segurando o lado do corpo. Não vi o rosto... e não ' +
          'quero pensar em quem pode ser.',
      },
    ],
  },
};
