import type { Clue, Suspect } from '@mystery/domain';

export interface AccusationJudgeInput {
  readonly briefing: { readonly title: string; readonly victim: string; readonly summary: string };
  /** O GABARITO: o culpado de verdade, com o segredo (como e por quê). Só o juiz vê. */
  readonly culprit: Suspect;
  readonly accused: Suspect;
  readonly reasoning: string;
  /** O caderno do jogador: as pistas que ele DE FATO descobriu. Citar outra é inventar. */
  readonly discoveredClues: readonly Clue[];
}

/** Um critério da rubrica: nota de 0 a 2, com a justificativa. */
export interface RubricScore {
  readonly score: 0 | 1 | 2;
  readonly why: string;
}

export interface AccusationVerdict {
  /** As pistas citadas são do caderno e sustentam a acusação? */
  readonly evidence: RubricScore;
  /** Explica como (meio) e por quê (motivo), de acordo com o que aconteceu? */
  readonly motiveAndMeans: RubricScore;
  /** O raciocínio é coerente e descarta as pistas que apontam para outros? */
  readonly logic: RubricScore;
  /** Soma dos critérios (0 a 6). Calculada no código, não pelo modelo. */
  readonly total: number;
  /** Uma frase para o jogador, no tom de Odin. */
  readonly feedback: string;
}

/**
 * PORT: "avalie o raciocínio desta acusação" (LLM-as-a-judge).
 *
 * Quem acertou o culpado o DOMÍNIO já sabe (é uma comparação de ids, sem LLM).
 * O juiz avalia o que o código não consegue: a QUALIDADE da explicação.
 * Opcional para o jogo: sem juiz, ou se ele falhar, a acusação vale do mesmo jeito.
 */
export interface AccusationJudge {
  judge(input: AccusationJudgeInput): Promise<AccusationVerdict>;
}
