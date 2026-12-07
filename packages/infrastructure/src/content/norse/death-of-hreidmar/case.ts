import { CaseId, ClueId, MysteryCase, SuspectId } from '@mystery/domain';

/**
 * Caso 2: A Morte de Hreidmar.
 *
 * Baseado na Edda em Prosa (Skáldskaparmál, cap. 39) e na Edda Poética
 * (Reginsmál), domínio público. No mito, Fafnir mata o pai enquanto ele dorme
 * para ficar com o ouro do resgate de Otr.
 *
 * As armadilhas para o jogador: a maldição de Andvari (aponta para o anão e
 * para Loki, o vilão do caso 1) e o martelo de Regin largado na porta.
 * Mudanças para o jogo: Andvari e Lyngheid como testemunhas, e a noite do crime
 * com todos na casa.
 */
const fafnir = SuspectId('fafnir');
const regin = SuspectId('regin');
const lyngheid = SuspectId('lyngheid');
const loki = SuspectId('loki');
const andvari = SuspectId('andvari');

export const DEATH_OF_HREIDMAR_ID = CaseId('death-of-hreidmar');

export const deathOfHreidmar = MysteryCase.create({
  id: DEATH_OF_HREIDMAR_ID,
  themeId: 'norse',
  title: 'A Morte de Hreidmar',
  victim: 'Hreidmar, o rei-anão',
  summary:
    'Os deuses mataram por engano Otr, filho do rei-anão Hreidmar, e pagaram o resgate com o ouro que ' +
    'Loki tomou do anão Andvari. Ao perder o ouro, Andvari o amaldiçoou: ele traria a morte a quem o ' +
    'possuísse. Naquela mesma noite, Hreidmar foi morto enquanto dormia, junto do tesouro. De manhã, ' +
    'Andvari apareceu à porta exigindo o seu anel de volta. Odin, ainda hóspede da casa, convoca você, ' +
    'völva, para achar o culpado antes que a maldição faça outra vítima.',
  culpritId: fafnir,
  suspects: [
    {
      id: fafnir,
      name: 'Fafnir',
      role: 'O filho mais velho e mais forte de Hreidmar',
      personality:
        'Grande, rude e desconfiado. Fala pouco, com raiva contida, e fica possessivo sempre que o ' +
        'assunto é o ouro.',
      coverStory:
        'Diz que dormiu a noite toda junto ao fogo do salão comprido e só acordou com o grito de ' +
        'Lyngheid. Jura que foi a maldição de Andvari: o anão disse que o ouro traria a morte. Lembra ' +
        'que Regin queria o ouro mais do que ninguém. Se perguntam sobre espadas, elmos ou o baú do pai, ' +
        'diz que não sabe de nada e muda de assunto.',
      secret:
        'Pediu ao pai uma parte do ouro e ouviu um não. De madrugada, pegou no baú do pai o elmo do ' +
        'terror e uma espada, e matou Hreidmar enquanto ele dormia. Quer o ouro todo só para si.',
    },
    {
      id: regin,
      name: 'Regin',
      role: 'O filho ferreiro de Hreidmar, o mais habilidoso dos anões',
      personality:
        'Inteligente, amargo e calculista. Fala com a precisão de um artesão e guarda rancor de tudo.',
      coverStory:
        'Diz que passou a noite na forja, trabalhando como sempre, e que de lá ouviu o grito de ' +
        'Lyngheid. Admite que brigou com o pai pelo ouro, mas diz que briga não é crime. Fica na ' +
        'defensiva quando perguntam sobre o martelo.',
      secret:
        'De madrugada, foi ao quarto do pai com o martelo para arrombar o baú e pegar a sua parte do ' +
        'ouro. Encontrou o pai já morto. No caminho, viu vazio o lugar de Fafnir junto ao fogo. Fugiu ' +
        'com medo de levar a culpa e deixou o martelo cair na soleira.',
    },
    {
      id: lyngheid,
      name: 'Lyngheid',
      role: 'A filha de Hreidmar',
      personality:
        'Quieta, observadora e leal à família. Escolhe as palavras com cuidado e se fecha quando ' +
        'sente que querem jogar um irmão contra o outro.',
      coverStory:
        'Diz que acordou com um barulho, correu ao quarto do pai e o encontrou morto, e então gritou e ' +
        'acordou a casa. Repete que uma irmã não acusa os próprios irmãos.',
      secret:
        'Chegou quando o pai ainda respirava. Ele só disse "meu próprio sangue..." e morreu. Ela ' +
        'entendeu que foi um dos irmãos, mas não sabe qual, e tem medo de dizer.',
    },
    {
      id: loki,
      name: 'Loki',
      role: 'Deus da trapaça, que pagou o resgate com ouro roubado',
      personality:
        'Charmoso, irônico e evasivo. Responde perguntas com perguntas, adora jogar a culpa nos outros ' +
        'e finge ofensa quando acusado.',
      coverStory:
        'Diz que ele, Odin e Hœnir pagaram o resgate honestamente e passaram a noite no salão de ' +
        'hóspedes, esperando o amanhecer para partir. Admite, rindo, que repetiu a maldição de Andvari ' +
        'para Hreidmar: "só um aviso educado". Aponta para Andvari, que jurou vingança.',
      secret:
        'Repetiu a maldição de propósito e, junto ao fogo, disse a Fafnir que o pai jamais dividiria ' +
        'um anel sequer. Queria ver a família se destruir pelo ouro. Não matou ninguém, mas sabe que ' +
        'acendeu a faísca.',
    },
    {
      id: andvari,
      name: 'Andvari',
      role: 'Anão que vive numa cachoeira em forma de lúcio, dono do ouro amaldiçoado',
      personality:
        'Pequeno, amargo e assustadiço. Resmunga, fala depressa e lamenta o ouro perdido a cada frase.',
      coverStory:
        'Diz que veio cobrar o que é seu e que a maldição fez o trabalho dela: quem tem o ouro morre. ' +
        'Garante que passou a noite na sua cachoeira e só chegou à casa de manhã.',
      secret:
        'De madrugada, subiu o rio para pegar de volta o seu anel. Na porta, viu sair do quarto do rei ' +
        'uma figura enorme, com o elmo do terror de Hreidmar, e fugiu apavorado para o rio, sem o anel. ' +
        'Não quer admitir que esteve lá.',
    },
  ],
  clues: [
    // --- Cenário (examinar) ---
    {
      id: ClueId('sword-wound'),
      title: 'O golpe fatal',
      description:
        'Hreidmar morreu na cama, com um único golpe de espada que atravessou o peito e cravou na ' +
        'madeira. Não há marca de martelo. Quem golpeou era alto e muito forte.',
      source: { kind: 'scene', location: 'Corpo de Hreidmar' },
      implicates: [fafnir],
    },
    {
      id: ClueId('smith-hammer'),
      title: 'O martelo de ferreiro',
      description:
        'Um martelo de ferreiro largado na soleira da casa, ainda sujo de fuligem fresca. Só uma pessoa ' +
        'nesta casa trabalha na forja.',
      source: { kind: 'scene', location: 'Soleira da casa' },
      implicates: [regin],
    },
    {
      id: ClueId('pike-scales'),
      title: 'Escamas no caminho',
      description:
        'Escamas de lúcio e pegadas pequenas e molhadas sobem da margem do rio até a porta da casa. ' +
        'Foram deixadas durante a noite.',
      source: { kind: 'scene', location: 'Margem do rio' },
      implicates: [andvari],
    },
    // --- Testemunhos (interrogar) ---
    {
      id: ClueId('fafnir-blames-curse'),
      title: 'A maldição, segundo Fafnir',
      description:
        'Fafnir jura que foi a maldição de Andvari: "o anão disse que o ouro traria a morte". E lembra ' +
        'que Regin queria o ouro mais do que ninguém. Por que tanta certeza?',
      source: { kind: 'testimony', suspectId: fafnir },
      implicates: [andvari, regin],
    },
    {
      id: ClueId('regin-at-night'),
      title: 'A visita de Regin',
      description:
        'Regin confessa que foi ao quarto do pai de madrugada, com o martelo, para arrombar o baú. ' +
        'Encontrou Hreidmar já morto. No caminho, viu vazio o lugar onde Fafnir diz ter dormido.',
      source: { kind: 'testimony', suspectId: regin },
      implicates: [regin, fafnir],
    },
    {
      id: ClueId('last-words'),
      title: 'As últimas palavras',
      description:
        'Lyngheid chegou quando o pai ainda respirava. Ele só disse: "meu próprio sangue...".',
      source: { kind: 'testimony', suspectId: lyngheid },
      implicates: [fafnir, regin],
    },
    {
      id: ClueId('loki-whisper'),
      title: 'A piada de Loki',
      description:
        'Loki admite que, junto ao fogo, disse a Fafnir que o pai jamais dividiria um anel sequer. ' +
        '"Só uma piada." Fafnir ficou calado o resto da noite.',
      source: { kind: 'testimony', suspectId: loki },
      implicates: [loki, fafnir],
    },
    {
      id: ClueId('terror-helm'),
      title: 'O vulto do elmo',
      description:
        'Andvari confessa que subiu o rio de madrugada para pegar de volta o seu anel. Na porta, viu ' +
        'sair do quarto do rei uma figura enorme, com o elmo do terror de Hreidmar.',
      source: { kind: 'testimony', suspectId: andvari },
      implicates: [fafnir],
    },
  ],
});
