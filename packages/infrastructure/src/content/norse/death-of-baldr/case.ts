import { CaseId, ClueId, MysteryCase, SuspectId } from '@mystery/domain';

/**
 * Caso 1: A Morte de Baldr.
 *
 * Baseado na Edda em Prosa (Gylfaginning), domínio público.
 * No mito, Höðr lança o visco, mas quem planejou foi Loki.
 * Acusar Höðr (o óbvio) é o erro que o jogo quer provocar.
 *
 * Conteúdo vive na infraestrutura porque é DADO, não regra.
 * Na Fase 4 ele vira seed do Postgres e é indexado para o RAG.
 */
const loki = SuspectId('loki');
const hodr = SuspectId('hodr');
const heimdall = SuspectId('heimdall');
const freya = SuspectId('freya');
const tyr = SuspectId('tyr');

export const DEATH_OF_BALDR_ID = CaseId('death-of-baldr');

export const deathOfBaldr = MysteryCase.create({
  id: DEATH_OF_BALDR_ID,
  themeId: 'norse',
  title: 'A Morte de Baldr',
  victim: 'Baldr, o deus da luz',
  summary:
    'Frigg fez todas as coisas do mundo jurarem não ferir seu filho Baldr. Os deuses, achando graça, ' +
    'passaram a atirar objetos nele por diversão. Hoje, no meio da brincadeira, Baldr caiu morto, ' +
    'atravessado por um dardo. Odin convoca você, völva, para descobrir o culpado antes que o ' +
    'Ragnarök desperte.',
  culpritId: loki,
  suspects: [
    {
      id: loki,
      name: 'Loki',
      role: 'Deus da trapaça, irmão de sangue de Odin',
      personality:
        'Charmoso, irônico e evasivo. Responde perguntas com perguntas, adora jogar a culpa nos outros ' +
        'e finge ofensa quando acusado.',
      coverStory:
        'Diz que passou a manhã inteira no salão, rindo da brincadeira com os outros deuses, e que não ' +
        'entende nada de plantas. Quando acusado, debocha e devolve a suspeita: foi Höðr quem lançou o ' +
        'dardo, todos viram. Se perguntam se ele se disfarçou, mudou de forma ou manipulou alguém, ' +
        'nega tudo com deboche, como quem acha a ideia ridícula.',
      secret:
        'Disfarçado de velha, arrancou de Frigg que só o visco não havia jurado. Cortou um ramo, fez o ' +
        'dardo e guiou a mão de Höðr. Planejou tudo.',
    },
    {
      id: hodr,
      name: 'Höðr',
      role: 'Deus cego, irmão de Baldr',
      personality: 'Gentil, abalado e cheio de culpa. Fala pouco e com a voz trêmula.',
      coverStory:
        'Diz que só queria participar da brincadeira, como todos os outros. Fala do irmão com carinho e ' +
        'evita o momento do arremesso, até ser perguntado diretamente sobre quem lançou o dardo.',
      secret:
        'Foi ele quem lançou o dardo, mas não sabia o que era: uma voz ofereceu o ramo e guiou seu braço. ' +
        'Tem vergonha e medo de admitir que lançou.',
    },
    {
      id: heimdall,
      name: 'Heimdall',
      role: 'Guardião da Bifröst, o que tudo vê e ouve',
      personality: 'Formal, orgulhoso e preciso. Detesta ter sua vigilância questionada.',
      coverStory:
        'Afirma que nunca abandona seu posto na Bifröst e que nada escapa aos seus olhos e ouvidos. ' +
        'Ofende-se quando duvidam da sua vigilância.',
      secret:
        'Deixou o posto por alguns minutos para assistir à brincadeira e por isso não viu quem entregou ' +
        'o dardo a Höðr. Não quer que Odin saiba.',
    },
    {
      id: freya,
      name: 'Freya',
      role: 'Deusa do amor e da guerra, senhora de Fólkvangr',
      personality: 'Elegante, perspicaz e desconfiada. Mede cada palavra.',
      coverStory:
        'Diz que estava ao lado de Frigg, consolando a mãe de Baldr, e que agora não confia em ninguém em ' +
        'Asgard. Responde com perguntas quando sente que estão desconfiando dela.',
      secret:
        'Viu Frigg conversando com uma velha desconhecida dias antes e não deu importância. Sente culpa ' +
        'por não ter avisado ninguém.',
    },
    {
      id: tyr,
      name: 'Tyr',
      role: 'Deus da guerra e da justiça, o de uma mão só',
      personality: 'Direto, honrado e impaciente. Fala como um soldado.',
      coverStory:
        'Diz que estava treinando com os einherjar e que a justiça de Odin deve ser feita com provas, ' +
        'não com pressa. Fala pouco, como um soldado.',
      secret:
        'Desconfia de Loki há muito tempo, mas não tem provas e teme parecer movido por rancor desde que ' +
        'perdeu a mão para Fenrir, filho de Loki.',
    },
  ],
  clues: [
    // --- Cenário (examinar) ---
    {
      id: ClueId('mistletoe-dart'),
      title: 'Dardo de visco',
      description:
        'O dardo que matou Baldr é feito de visco, uma planta jovem e frágil. Frigg fez tudo jurar... ' +
        'mas o visco parece ter ficado de fora. Quem sabia disso?',
      source: { kind: 'scene', location: 'Corpo de Baldr' },
      implicates: [],
    },
    {
      id: ClueId('red-hair'),
      title: 'Fios de cabelo ruivo',
      description:
        'Presos num galho de carvalho cortado a oeste de Valhalla, onde cresce o visco, há fios de cabelo ' +
        'ruivo. Poucos em Asgard têm cabelo dessa cor.',
      source: { kind: 'scene', location: 'Bosque a oeste de Valhalla' },
      implicates: [loki],
    },
    {
      id: ClueId('empty-post'),
      title: 'Posto vazio na Bifröst',
      description:
        'O chifre Gjallarhorn está largado no chão do posto de vigia, ainda úmido de hidromel.',
      source: { kind: 'scene', location: 'Ponte Bifröst' },
      implicates: [heimdall],
    },
    // --- Testemunhos (interrogar) ---
    {
      id: ClueId('guided-hand'),
      title: 'A mão guiada',
      description:
        'Höðr admite: foi ele quem lançou o dardo, mas alguém pôs o ramo em sua mão e guiou seu braço, ' +
        'dizendo que era só mais uma brincadeira.',
      source: { kind: 'testimony', suspectId: hodr },
      implicates: [hodr, loki],
    },
    {
      id: ClueId('old-woman'),
      title: 'A velha desconhecida',
      description:
        'Freya viu Frigg conversando com uma velha que ninguém em Asgard conhecia, dias antes da morte. ' +
        'Loki é famoso por mudar de forma.',
      source: { kind: 'testimony', suspectId: freya },
      implicates: [loki],
    },
    {
      id: ClueId('left-the-post'),
      title: 'O guardião ausente',
      description:
        'Heimdall confessa que deixou a Bifröst para assistir à brincadeira e não viu quem se aproximou de Höðr.',
      source: { kind: 'testimony', suspectId: heimdall },
      implicates: [],
    },
    {
      id: ClueId('loki-accuses-hodr'),
      title: 'A acusação de Loki',
      description:
        'Loki insiste que foi Höðr quem lançou o dardo, "todos viram". Por que tanta pressa em apontar?',
      source: { kind: 'testimony', suspectId: loki },
      implicates: [hodr],
    },
    {
      id: ClueId('tyr-suspicion'),
      title: 'A suspeita de Tyr',
      description: 'Tyr viu Loki sair do salão em direção ao bosque oeste na manhã do crime.',
      source: { kind: 'testimony', suspectId: tyr },
      implicates: [loki],
    },
  ],
});
