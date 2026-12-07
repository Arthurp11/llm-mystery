import type { CancelSignal } from './cancel-signal.js';
import type { CaseId, Clue, ClueId, Interrogation, Suspect } from '@mystery/domain';

export interface SuspectDialogueInput {
  /** Em qual caso estamos (o RAG da Fase 4 filtra o conhecimento por caso). */
  readonly caseId: CaseId;
  /** O que todo mundo em Asgard sabe sobre o caso (o LLM precisa desse contexto). */
  readonly briefing: { readonly title: string; readonly victim: string; readonly summary: string };
  readonly suspect: Suspect;
  readonly question: string;
  /** Perguntas anteriores feitas a ESTE suspeito. */
  readonly history: readonly Interrogation[];
  /** Pistas que este suspeito pode revelar, se for convencido. */
  readonly knownClues: readonly Clue[];
}

/** O mesmo contexto da pergunta, antes de existir a pergunta (para aquecer). */
export type SuspectWarmUpInput = Omit<SuspectDialogueInput, 'question'>;

export interface SuspectDialogueOutput {
  readonly answer: string;
  /** Pista que a resposta revelou, se alguma. O domínio confere se é válida. */
  readonly revealedClueId: ClueId | null;
  /** Como o suspeito reagiu (ex.: "nervoso"). Opcional: o roteiro fixo não tem emoção. */
  readonly emotion?: string | null;
}

export interface SuspectDialogueOptions {
  /**
   * STREAMING: chamado a cada pedaço novo da fala, enquanto ela é gerada.
   * Opcional dos dois lados: quem chama pode não querer, e o adapter pode não
   * suportar (o roteiro fixo responde de uma vez e nunca chama).
   * A resposta FINAL continua sendo o retorno de `respond`: os pedaços são só prévia.
   */
  readonly onAnswerDelta?: (delta: string) => void;
  /**
   * CANCELAMENTO: abortado quando a resposta não interessa mais (ex.: o jogador
   * fechou a conexão). Quem implementa deve parar o trabalho e rejeitar.
   */
  readonly signal?: CancelSignal;
}

/**
 * PORT: "faça este suspeito responder".
 *
 * Note que ele fala a língua do JOGO (suspeito, pergunta, pista), não a do LLM
 * (prompt, tokens, temperatura). Na Fase 3, um adapter vai implementá-lo usando
 * um LLM; a aplicação nunca vai saber que existe um LLM por trás.
 */
export interface SuspectDialogue {
  respond(
    input: SuspectDialogueInput,
    options?: SuspectDialogueOptions,
  ): Promise<SuspectDialogueOutput>;

  /**
   * AQUECER (opcional): o jogador abriu a conversa e ainda está digitando.
   * Quem implementa pode adiantar o trabalho que não depende da pergunta
   * (ex.: o LLM ler a parte fixa do prompt). É só otimização: nada muda na
   * resposta, e quem não precisa (o roteiro fixo) simplesmente não implementa.
   */
  warmUp?(input: SuspectWarmUpInput): Promise<void>;
}
