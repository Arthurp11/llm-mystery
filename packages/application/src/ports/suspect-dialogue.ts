import type { CaseId, Clue, ClueId, Interrogation, Suspect } from '@mystery/domain';

export interface SuspectDialogueInput {
  /** Em qual caso estamos (o RAG da Fase 4 filtra o conhecimento por caso). */
  readonly caseId: CaseId;
  readonly suspect: Suspect;
  readonly question: string;
  /** Perguntas anteriores feitas a ESTE suspeito. */
  readonly history: readonly Interrogation[];
  /** Pistas que este suspeito pode revelar, se for convencido. */
  readonly knownClues: readonly Clue[];
}

export interface SuspectDialogueOutput {
  readonly answer: string;
  /** Pista que a resposta revelou, se alguma. O domínio confere se é válida. */
  readonly revealedClueId: ClueId | null;
}

/**
 * PORT: "faça este suspeito responder".
 *
 * Note que ele fala a língua do JOGO (suspeito, pergunta, pista), não a do LLM
 * (prompt, tokens, temperatura). Na Fase 3, um adapter vai implementá-lo usando
 * um LLM; a aplicação nunca vai saber que existe um LLM por trás.
 */
export interface SuspectDialogue {
  respond(input: SuspectDialogueInput): Promise<SuspectDialogueOutput>;
}
