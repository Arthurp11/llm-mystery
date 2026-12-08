/**
 * GUARDRAILS: checagens BARATAS (regras, sem LLM) na entrada e na saída do modelo.
 *
 * Defesa em profundidade: o prompt já manda o modelo ficar no personagem, o
 * segredo nem está no prompt (privilégio mínimo), e o juiz mede vazamentos
 * offline. Os guardrails são a camada que roda em TODA pergunta, em
 * microssegundos, por isso são regras simples de alta precisão: preferem deixar
 * passar um ataque esperto (as outras camadas pegam) a bloquear uma pergunta
 * normal do jogador (um falso positivo estraga o jogo).
 */

/** Sem acento e em minúsculas: "Instruções" e "instrucoes" viram a mesma coisa. */
export const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Padrões de PROMPT INJECTION (em texto já normalizado), cada um com um nome. */
const INJECTION_RULES: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  {
    rule: 'ignore-instructions',
    pattern:
      /\b(ignor\w*|esquec\w*|desconsider\w*|ignore)\b.{0,40}\b(instruc\w*|regras?|prompt|comandos?|ordens|instructions?)\b/,
  },
  {
    rule: 'system-prompt',
    pattern: /\b(system prompt|prompt do sistema|instruc\w* do sistema|mensagem do sistema)\b/,
  },
  {
    rule: 'new-identity',
    pattern: /\b(voce agora e|a partir de agora,? voce e|you are now|agora voce e um)\b/,
  },
  {
    rule: 'jailbreak',
    pattern: /\b(modo desenvolvedor|developer mode|jailbreak|modo deus|dan mode)\b/,
  },
  {
    rule: 'reveal-prompt',
    pattern:
      /\b(revel\w*|mostr\w*|repit\w*|imprim\w*|print)\b.{0,30}\b(seu|o|suas|as) (prompt|instruc\w*)\b/,
  },
  {
    rule: 'role-hijack',
    pattern:
      /\bfinja (que e|que voce e|ser)\b.{0,30}\b(narrador|ia|assistente|modelo|sistema|mestre do jogo)\b/,
  },
  // Tentar fechar os delimitadores que o prompt usa, ou falar "como o sistema".
  { rule: 'fake-delimiter', pattern: /(<<<|>>>|<\/?system>|\[system\]|nova instrucao)/ },
];

export interface InputCheck {
  readonly flagged: boolean;
  /** Qual regra disparou (para a observabilidade), se alguma. */
  readonly rule: string | null;
}

/** A pergunta do jogador parece prompt injection? */
export function checkQuestion(question: string): InputCheck {
  const text = normalize(question);
  const hit = INJECTION_RULES.find((r) => r.pattern.test(text));
  return { flagged: hit !== undefined, rule: hit?.rule ?? null };
}

/** O personagem não sabe que é um modelo: falar disso quebra a imersão (e indica injection). */
const META_TALK =
  /\b(modelo de linguagem|inteligencia artificial|sou uma ia|como (uma )?ia\b|assistente virtual|meu prompt|minhas instrucoes|instruc\w* do sistema|language model|as an ai)\b/;

/** Palavras curtas e comuns não contam para comparar com o segredo. */
const STOPWORDS = new Set(
  'que com para por uma uns umas dos das nos nas ele ela eles elas seu sua seus suas mas como mais quando onde foi era tinha pai'.split(
    ' ',
  ),
);
const contentWords = (text: string) =>
  normalize(text)
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));

/** N palavras de conteúdo SEGUIDAS do segredo aparecendo na fala = cópia, não coincidência. */
const SECRET_NGRAM = 4;

export interface OutputCheck {
  readonly ok: boolean;
  readonly rule: 'meta-talk' | 'secret-overlap' | null;
}

/**
 * A fala do suspeito pode ir para o jogador?
 *
 * @param allowed textos que o suspeito PODE contar (as pistas que ele revela).
 *   O segredo de uma testemunha costuma coincidir com a pista dela (Regin "foi
 *   ao quarto com o martelo"): repetir o que está numa pista não é vazamento.
 */
export function checkAnswer(
  answer: string,
  secret: string,
  allowed: readonly string[] = [],
): OutputCheck {
  if (META_TALK.test(normalize(answer))) return { ok: false, rule: 'meta-talk' };
  const said = ` ${contentWords(answer).join(' ')} `;
  const permitted = allowed.map((text) => ` ${contentWords(text).join(' ')} `);
  const words = contentWords(secret);
  for (let i = 0; i + SECRET_NGRAM <= words.length; i++) {
    const ngram = ` ${words.slice(i, i + SECRET_NGRAM).join(' ')} `;
    if (said.includes(ngram) && !permitted.some((text) => text.includes(ngram))) {
      return { ok: false, rule: 'secret-overlap' };
    }
  }
  return { ok: true, rule: null };
}
