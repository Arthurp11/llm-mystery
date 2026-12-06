import type {
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOutput,
} from '@mystery/application';
import type { ClueId } from '@mystery/domain';

/** Uma revelação: se a pergunta tocar num destes assuntos, o suspeito conta a pista. */
export interface ScriptedReveal {
  readonly clueId: ClueId;
  /**
   * Palavras-chave (sem acento, minúsculas). Basta uma aparecer na pergunta.
   * Casam com o INÍCIO de uma palavra: "suspeit" pega "suspeito" e "suspeita",
   * mas "onde" não pega "responde" e "viu" não pega "ouviu".
   */
  readonly keywords: readonly string[];
  readonly answer: string;
}

export interface SuspectScript {
  /** Falas genéricas quando a pergunta não toca em nada importante (usadas em rodízio). */
  readonly fallbacks: readonly [string, ...string[]];
  readonly reveals: readonly ScriptedReveal[];
}

/** Roteiro de um caso: um script por suspeito (chave = suspectId). */
export type CaseScript = Readonly<Record<string, SuspectScript>>;

/**
 * ADAPTER do port SuspectDialogue com falas PRÉ-ESCRITAS, sem IA.
 *
 * Não é um dublê de teste: é uma implementação de verdade, útil para
 * desenvolver a interface sem gastar tokens e para testes end-to-end previsíveis.
 * Na Fase 3, o composition root troca este adapter pelo que usa um LLM.
 */
export class ScriptedSuspectDialogue implements SuspectDialogue {
  /** @param scripts roteiros por caso (chave = caseId). */
  constructor(private readonly scripts: Readonly<Record<string, CaseScript>>) {}

  async respond(input: SuspectDialogueInput): Promise<SuspectDialogueOutput> {
    const script = this.scripts[input.caseId]?.[input.suspect.id];
    if (!script) {
      return { answer: `${input.suspect.name} observa você em silêncio.`, revealedClueId: null };
    }

    const words = simplify(input.question).split(/[^a-z0-9]+/);
    // Só revela pistas que este suspeito realmente conhece no caso.
    const known = new Set(input.knownClues.map((c) => c.id));
    const reveal = script.reveals.find(
      (r) =>
        known.has(r.clueId) && r.keywords.some((k) => words.some((word) => word.startsWith(k))),
    );
    if (reveal) return { answer: reveal.answer, revealedClueId: reveal.clueId };

    // Rodízio determinístico: a mesma conversa sempre gera as mesmas falas.
    const answer = script.fallbacks[input.history.length % script.fallbacks.length]!;
    return { answer, revealedClueId: null };
  }
}

/** "Você viu o VISCO?" → "voce viu o visco?" (sem acentos, minúsculas). */
function simplify(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
