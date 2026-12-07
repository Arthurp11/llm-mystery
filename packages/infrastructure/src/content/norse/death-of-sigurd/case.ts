import { CaseId, ClueId, MysteryCase, SuspectId } from '@mystery/domain';

/**
 * Caso 3: A Morte de Sigurd.
 *
 * Baseado na Saga dos Volsungos e na Edda Poética (Brot af Sigurðarkviðu,
 * Sigurðarkviða hin skamma), domínio público. No mito, Brynhild exige a morte
 * de Sigurd, e Gunnar e Högni, presos a um juramento com ele, mandam o caçula
 * Guttorm, que o apunhala na cama.
 *
 * Mudanças para o jogo: Guttorm age sozinho, pelo ouro de Fafnir, e Brynhild
 * (que jurou em público querer Sigurd morto) é a suspeita óbvia. E Guttorm
 * sobrevive: a espada que Sigurd atirou o feriu e ficou no batente, e o
 * sangue dele vira pista.
 */
const brynhild = SuspectId('brynhild');
const gunnar = SuspectId('gunnar');
const hogni = SuspectId('hogni');
const guttorm = SuspectId('guttorm');
const gudrun = SuspectId('gudrun');

export const DEATH_OF_SIGURD_ID = CaseId('death-of-sigurd');

export const deathOfSigurd = MysteryCase.create({
  id: DEATH_OF_SIGURD_ID,
  themeId: 'norse',
  title: 'A Morte de Sigurd',
  victim: 'Sigurd, o matador de dragões',
  summary:
    'Sigurd, o herói que matou o dragão Fafnir e ficou com o ouro amaldiçoado de Andvari, foi ' +
    'apunhalado na própria cama, no salão do rei Gunnar, numa aldeia à beira-mar. Na véspera, a ' +
    'valquíria Brynhild, esposa do rei, jurou diante de todos que queria Sigurd morto, por ter sido ' +
    'enganada por ele. Gunnar pede a você, völva, que descubra o assassino antes que a vingança ' +
    'incendeie a aldeia.',
  culpritId: guttorm,
  suspects: [
    {
      id: brynhild,
      name: 'Brynhild',
      role: 'Valquíria, esposa do rei Gunnar',
      personality:
        'Altiva, fria e feroz. Não pede desculpas e fala de vingança sem medo nem vergonha.',
      coverStory:
        'Diz que não saiu dos seus aposentos a noite inteira. Não esconde que odiava Sigurd por tê-la ' +
        'enganado, mas diz que uma valquíria mata de frente, à luz do dia, e não com faca no escuro.',
      secret:
        'Exigiu de Gunnar a morte de Sigurd e, ao anoitecer, riscou uma maldição na pedra rúnica em ' +
        'frente ao salão. Desejou a morte dele, mas não a causou com as próprias mãos.',
    },
    {
      id: gunnar,
      name: 'Gunnar',
      role: 'Rei da aldeia, cunhado de Sigurd',
      personality:
        'Orgulhoso, cansado e dividido entre a honra e a esposa. Fala como rei, mas evita olhar nos olhos.',
      coverStory:
        'Diz que passou a noite no salão, bebendo com Högni, e que Sigurd era como um irmão para ele. ' +
        'Ofende-se se sugerem que ele quebraria a palavra dada.',
      secret:
        'Brynhild exigiu a morte de Sigurd, e ele prometeu que daria um jeito. Mas ele e Högni juraram ' +
        'irmandade de sangue com Sigurd e não podiam erguer a mão contra ele. Sabe que só Guttorm, o ' +
        'caçula, não fez esse juramento, e teme que a promessa feita a Brynhild tenha chegado aos ' +
        'ouvidos errados.',
    },
    {
      id: hogni,
      name: 'Högni',
      role: 'Irmão do rei, o conselheiro',
      personality: 'Calmo, sensato e franco. Pensa antes de falar e não suporta mentiras.',
      coverStory:
        'Diz que bebeu com Gunnar no salão até tarde e depois foi dormir. Aconselhou o irmão a não ' +
        'ouvir Brynhild e lembra que quem quebra a palavra perde a honra.',
      secret:
        'No banquete, Guttorm passou a noite perguntando onde Sigurd guardava o ouro de Fafnir e ' +
        'falando em ter um drakkar só seu. Högni achou que era o hidromel falando e agora se culpa.',
    },
    {
      id: guttorm,
      name: 'Guttorm',
      role: 'O irmão mais novo do rei',
      personality:
        'Jovem, impulsivo e sedento de fama. Fala alto, se gaba e se irrita quando não o levam a sério.',
      coverStory:
        'Diz que passou a noite no galpão dos barcos, consertando o drakkar, e que não ouviu nada até o ' +
        'amanhecer. Acusa Brynhild: todos a ouviram jurar a morte de Sigurd. Se perguntam sobre ' +
        'ferimento, sangue ou o jeito como anda, diz que se cortou no trabalho do barco.',
      secret:
        'Queria o ouro de Fafnir para ter o próprio drakkar e a própria glória. De madrugada, entrou no ' +
        'quarto e apunhalou Sigurd na cama. Sigurd ainda atirou a espada Gram, que o cortou no flanco ' +
        'antes de cravar no batente. Esconde o ferimento sob a capa.',
    },
    {
      id: gudrun,
      name: 'Gudrun',
      role: 'Viúva de Sigurd, irmã do rei',
      personality: 'Abalada, orgulhosa e protetora da família. Alterna entre o choro e a raiva.',
      coverStory:
        'Diz que acordou com o marido já ferido e que não viu nada no escuro. Culpa Brynhild, com quem ' +
        'brigou no rio na véspera.',
      secret:
        'Viu um vulto magro, de rapaz, fugir pela porta curvado, segurando o lado do corpo, depois que ' +
        'Sigurd atirou Gram. Não viu o rosto, mas teme que seja alguém da família e se cala para ' +
        'protegê-la.',
    },
  ],
  clues: [
    // --- Cenário (examinar) ---
    {
      id: ClueId('gram-in-doorframe'),
      title: 'Gram no batente',
      description:
        'A espada de Sigurd, Gram, está cravada no batente da porta do quarto, com sangue na lâmina. ' +
        'Antes de morrer, Sigurd a atirou no assassino, e acertou: quem fugiu por esta porta saiu ferido.',
      source: { kind: 'scene', location: 'Porta do quarto de Sigurd' },
      implicates: [],
    },
    {
      id: ClueId('blood-trail'),
      title: 'O rastro de sangue',
      description:
        'Gotas de sangue descem da casa de Sigurd até o galpão dos barcos. Lá dentro, escondido sob uma ' +
        'vela de drakkar, há um pano ensopado de sangue.',
      source: { kind: 'scene', location: 'Galpão dos barcos' },
      implicates: [guttorm],
    },
    {
      id: ClueId('curse-runes'),
      title: 'A maldição na pedra',
      description:
        'Na pedra rúnica em frente ao salão, alguém riscou uma maldição nova: "que o traidor não veja ' +
        'outro inverno". Poucos aqui sabem escrever runas assim: é saber de valquíria.',
      source: { kind: 'scene', location: 'Pedra rúnica do salão' },
      implicates: [brynhild],
    },
    // --- Testemunhos (interrogar) ---
    {
      id: ClueId('brynhild-demand'),
      title: 'A exigência de Brynhild',
      description:
        'Brynhild admite que riscou a maldição na pedra e que exigiu de Gunnar a morte de Sigurd. Mas ' +
        'jura que não saiu do quarto: "uma valquíria mata de frente, não com faca no escuro".',
      source: { kind: 'testimony', suspectId: brynhild },
      implicates: [brynhild, gunnar],
    },
    {
      id: ClueId('gunnar-oath'),
      title: 'O juramento de sangue',
      description:
        'Gunnar confessa que prometeu a Brynhild dar um jeito em Sigurd. Mas ele e Högni juraram ' +
        'irmandade de sangue com Sigurd e não podiam erguer a mão contra ele. Só Guttorm, o caçula, ' +
        'não fez esse juramento.',
      source: { kind: 'testimony', suspectId: gunnar },
      implicates: [gunnar, guttorm],
    },
    {
      id: ClueId('hogni-gold'),
      title: 'As perguntas de Guttorm',
      description:
        'Högni conta que, no banquete, Guttorm passou a noite perguntando onde Sigurd guardava o ouro ' +
        'de Fafnir e falando em ter um drakkar só seu.',
      source: { kind: 'testimony', suspectId: hogni },
      implicates: [guttorm],
    },
    {
      id: ClueId('fleeing-shadow'),
      title: 'O vulto na porta',
      description:
        'Gudrun acordou quando Sigurd atirou Gram. Viu um vulto magro, de rapaz, fugir pela porta ' +
        'curvado, segurando o lado do corpo.',
      source: { kind: 'testimony', suspectId: gudrun },
      implicates: [guttorm],
    },
    {
      id: ClueId('guttorm-blames-brynhild'),
      title: 'A acusação de Guttorm',
      description:
        'Guttorm insiste que foi Brynhild: todos a ouviram jurar a morte de Sigurd. Por que tanta ' +
        'pressa em apontar?',
      source: { kind: 'testimony', suspectId: guttorm },
      implicates: [brynhild],
    },
  ],
});
