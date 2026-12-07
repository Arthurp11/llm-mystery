/**
 * DATASET ROTULADO da busca (o R do RAG): pergunta → trechos que a respondem.
 *
 * `relevant` lista os chunks que servem como resposta (qualquer um conta).
 * As perguntas cobrem os jeitos em que cada tipo de busca costuma errar:
 * sinônimos (ruim para palavras), nomes raros (ruim para vetor), sem acento,
 * em inglês, e uma palavra só.
 *
 * Os ids são `arquivo#posição`: editar uma ficha de lore pode exigir atualizar aqui.
 */
export interface RetrievalCase {
  /** O caso da partida: a busca só enxerga a lore geral e a lore DESTE caso. */
  readonly caseId: string;
  readonly suspectId: string;
  readonly question: string;
  readonly relevant: readonly string[];
  /** Que tipo de dificuldade o caso testa (para ler o resultado por grupo). */
  readonly kind:
    | 'paráfrase'
    | 'nome raro'
    | 'nome obscuro'
    | 'sem acento'
    | 'inglês'
    | 'palavra só'
    | 'acompanhamento';
  /** Conversa anterior com o suspeito (perguntas de acompanhamento: "e ele?"). */
  readonly history?: readonly { readonly question: string; readonly answer: string }[];
}

const c = (
  suspectId: string,
  question: string,
  relevant: string[],
  kind: RetrievalCase['kind'] = 'paráfrase',
): RetrievalCase => ({ caseId: 'death-of-baldr', suspectId, question, relevant, kind });

/** Perguntas de outro caso (o padrão acima é o caso de Baldr). */
const inCase = (caseId: string, cases: RetrievalCase[]): RetrievalCase[] =>
  cases.map((x) => ({ ...x, caseId }));

export const norseLoreRetrievalCases: readonly RetrievalCase[] = [
  // Tyr
  c('tyr', 'Do que era feita a corrente que prendeu o lobo?', ['norse/fenrir#1']),
  c('tyr', 'O que é Gleipnir?', ['norse/fenrir#1'], 'nome raro'),
  c('tyr', 'Como você perdeu a mão?', ['norse/fenrir#1', 'norse/deuses#6']),
  c('tyr', 'Quais correntes o lobo arrebentou?', ['norse/fenrir#0']),
  c('tyr', 'Como era a brincadeira de atirar coisas em Baldr?', ['norse/baldr#2']),
  c('tyr', 'O que os guerreiros mortos fazem em Valhalla?', ['norse/mundo#2']),
  c('tyr', 'O que vai acontecer no fim do mundo?', ['norse/mundo#4']),
  c('tyr', 'Fenrir', ['norse/fenrir#0', 'norse/fenrir#1', 'norse/deuses#7'], 'palavra só'),
  // Heimdall
  c('heimdall', 'Quem vigia a ponte do arco-íris?', ['norse/deuses#4', 'norse/mundo#1']),
  c('heimdall', 'Por que o vermelho da Bifrost queima?', ['norse/mundo#1'], 'sem acento'),
  c('heimdall', 'Como se chama o seu cavalo?', ['norse/himinbjorg#1']),
  c(
    'heimdall',
    'Quando você vai tocar o Gjallarhorn?',
    ['norse/himinbjorg#0', 'norse/mundo#4'],
    'nome raro',
  ),
  c('heimdall', 'Você já brigou com Loki?', ['norse/brisingamen#1']),
  c('heimdall', 'Por que Odin foi até o reino dos mortos?', ['norse/baldr#0']),
  c('heimdall', 'O que é Yggdrasil?', ['norse/mundo#3'], 'nome raro'),
  c('heimdall', 'Huginn e Muninn', ['norse/deuses#0'], 'palavra só'),
  c(
    'heimdall',
    'O que é Himinbjorg?',
    ['norse/himinbjorg#0', 'norse/mundo#0', 'norse/deuses#4'],
    'sem acento',
  ),
  // Freya
  c('freya', 'Quem roubou o seu colar?', ['norse/brisingamen#1']),
  c('freya', 'Que preço você pagou pelo Brísingamen?', ['norse/brisingamen#0'], 'nome raro'),
  c('freya', 'O que é seidr?', ['norse/seidr#0'], 'sem acento'),
  c('freya', 'Você sabe fazer magia para ver o futuro?', ['norse/seidr#0']),
  c('freya', 'Quem puxa a sua carruagem?', ['norse/deuses#5']),
  c('freya', 'Por que as suas lágrimas viram ouro?', ['norse/deuses#5']),
  c('freya', 'Quem é a mãe de Baldr?', ['norse/deuses#1', 'norse/deuses#2']),
  c('freya', 'Folkvangr', ['norse/deuses#5', 'norse/mundo#0'], 'palavra só'),
  // Höðr
  c('hodr', 'Como você sabe quem está chegando se não enxerga?', ['norse/hodr-sentidos#0']),
  c('hodr', 'Você gostava do seu irmão?', ['norse/hodr-sentidos#1']),
  c('hodr', 'Quem é Hodr?', ['norse/deuses#3'], 'sem acento'),
  c('hodr', 'Odin tem quantos olhos?', ['norse/deuses#0', 'norse/mundo#3']),
  // Loki
  c('loki', 'Como nasceu Sleipnir?', ['norse/deuses#8'], 'nome raro'),
  c('loki', 'Quem são os seus filhos?', ['norse/deuses#7']),
  c('loki', 'Você já se transformou num animal?', ['norse/deuses#7', 'norse/deuses#8']),
  c('loki', 'Who built the wall around Asgard?', ['norse/deuses#8'], 'inglês'),
  c('loki', 'What did Frigg do to protect her son?', ['norse/baldr#1'], 'inglês'),
  c('loki', 'Onde fica o poço da sabedoria?', ['norse/mundo#3']),
  c('loki', 'Para onde vão os que morrem em batalha?', ['norse/mundo#2', 'norse/deuses#5']),

  // Nomes OBSCUROS: estão nas fichas, mas quase não aparecem na internet
  // (o modelo de embeddings provavelmente nunca os viu no treino).
  c('tyr', 'O que aconteceu com Læðingr?', ['norse/fenrir#0'], 'nome obscuro'),
  c('tyr', 'E a corrente Drómi?', ['norse/fenrir#0'], 'nome obscuro'),
  c('tyr', 'Quem é Heiðrún?', ['norse/mundo#2'], 'nome obscuro'),
  c('tyr', 'O que é Sæhrímnir?', ['norse/mundo#2'], 'nome obscuro'),
  c('heimdall', 'O que aconteceu em Singasteinn?', ['norse/brisingamen#1'], 'nome obscuro'),
  c('heimdall', 'Gulltoppr', ['norse/himinbjorg#1', 'norse/deuses#4'], 'nome obscuro'),
  c('freya', 'Como é o salão Sessrúmnir?', ['norse/deuses#5'], 'nome obscuro'),
  c('freya', 'Quem é Óðr?', ['norse/deuses#5'], 'nome obscuro'),
  c('loki', 'Quem é Angrboða?', ['norse/deuses#7'], 'nome obscuro'),
  c('loki', 'E a sua esposa Sigyn?', ['norse/deuses#7'], 'nome obscuro'),
  c('hodr', 'O que é Hliðskjálf?', ['norse/deuses#0'], 'nome obscuro'),
  c('hodr', 'Onde fica Fensalir?', ['norse/deuses#1', 'norse/mundo#0'], 'nome obscuro'),

  // ACOMPANHAMENTO: a pergunta sozinha não diz o assunto; só a conversa diz.
  // A busca fixa (Fase 4) só vê a pergunta; um agente pode ler a conversa e buscar pelo nome.
  followUp(
    'tyr',
    'Você conhece o lobo Fenrir?',
    'Conheço. Fui eu que o alimentei.',
    'E como ele foi preso?',
    ['norse/fenrir#0', 'norse/fenrir#1'],
  ),
  followUp(
    'freya',
    'Você tem um colar famoso?',
    'Tenho, o Brísingamen.',
    'E quem o roubou de você?',
    ['norse/brisingamen#1'],
  ),
  followUp('heimdall', 'Você conhece Loki?', 'Conheço bem demais.', 'Vocês dois já lutaram?', [
    'norse/brisingamen#1',
  ]),
  followUp('loki', 'Odin tem um cavalo?', 'Sleipnir, de oito patas.', 'E como ele nasceu?', [
    'norse/deuses#8',
  ]),
  followUp('hodr', 'Você gostava de Baldr?', 'Era o meu irmão mais querido.', 'Onde ele morava?', [
    'norse/deuses#2',
    'norse/mundo#0',
  ]),

  // CASO 2: a casa de Hreidmar. A ficha da forja só Regin conhece; a da cachoeira, só Andvari.
  ...inCase('death-of-hreidmar', [
    c('regin', 'Como você trabalha na forja?', ['norse/regin#0']),
    c('regin', 'Seu pai dava valor ao que você fazia?', ['norse/regin#1']),
    c('fafnir', 'Quem são os filhos de Hreidmar?', ['norse/hreidmar#0']),
    c('lyngheid', 'Como o seu irmão Otr morreu?', ['norse/hreidmar#1']),
    c('fafnir', 'Quanto ouro os deuses tiveram de pagar?', ['norse/resgate-de-otr#0']),
    c('loki', 'Como você conseguiu o ouro do anão?', ['norse/resgate-de-otr#1']),
    c('andvari', 'Que maldição você lançou sobre o tesouro?', [
      'norse/resgate-de-otr#2',
      'norse/andvari#1',
    ]),
    c('andvari', 'O que é Andvaranaut?', ['norse/andvari#1'], 'nome raro'),
    c('andvari', 'Por que voce vive como um lucio?', ['norse/andvari#0'], 'sem acento'),
    c('loki', 'How much gold covered the otter skin?', ['norse/resgate-de-otr#0'], 'inglês'),
    c('lyngheid', 'Hreidmar', ['norse/hreidmar#0', 'norse/hreidmar#1'], 'palavra só'),
  ]),

  // CASO 3: a aldeia de Gunnar. As runas das valquírias, só Brynhild conhece.
  ...inCase('death-of-sigurd', [
    c('brynhild', 'Que runas as valquírias aprendem?', ['norse/runas-de-brynhild#0']),
    c('brynhild', 'Por que Odin te pôs para dormir?', ['norse/brynhild#0']),
    c('gunnar', 'Quem atravessou o muro de fogo?', ['norse/brynhild#1']),
    c('gudrun', 'O que aconteceu entre vocês duas no rio?', ['norse/brynhild#2']),
    c('hogni', 'Quem é a sua mãe?', ['norse/gjukungos#0']),
    c('gudrun', 'Por que Sigurd esqueceu Brynhild?', ['norse/gjukungos#1']),
    c('guttorm', 'Como Sigurd matou o dragão?', ['norse/sigurd#2']),
    c('hogni', 'Quem forjou a espada de Sigurd?', ['norse/sigurd#1']),
    c('guttorm', 'Como é o salão do rei?', ['norse/aldeia-de-gunnar#0']),
    c('gudrun', 'Quem é Grani?', ['norse/sigurd#0'], 'nome raro'),
    c('brynhild', 'O que fica em Gnitaheid?', ['norse/sigurd#2'], 'nome obscuro'),
    c('hogni', 'Quem e Gjuki?', ['norse/gjukungos#0'], 'sem acento'),
    c('gunnar', 'Gram', ['norse/sigurd#1'], 'palavra só'),
  ]),
];

function followUp(
  suspectId: string,
  previousQuestion: string,
  previousAnswer: string,
  question: string,
  relevant: string[],
): RetrievalCase {
  return {
    caseId: 'death-of-baldr',
    suspectId,
    question,
    relevant,
    kind: 'acompanhamento',
    history: [{ question: previousQuestion, answer: previousAnswer }],
  };
}
