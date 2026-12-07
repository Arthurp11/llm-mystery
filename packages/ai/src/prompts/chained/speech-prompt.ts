import type { KnowledgeSnippet, SuspectDialogueInput } from '@mystery/application';
import type { Clue } from '@mystery/domain';
import type { LlmMessage } from '../../llm-client.js';

/**
 * Uma VERSÃO do prompt de fala (passo 2 da cadeia). Todas usam o `speechSchema`.
 * As versões antigas ficam no repositório para comparar (ask com SPEECH=speech-v1).
 */
export interface SpeechPrompt {
  readonly version: string;
  buildMessages(
    input: SuspectDialogueInput,
    clueToTell: Clue | null,
    historyWindow: number,
    /** O que a busca (RAG) encontrou na memória deste suspeito. */
    knowledge: readonly KnowledgeSnippet[],
    /** Resumo das trocas antigas (memória de longo prazo), se houver. */
    summary?: string | null,
  ): LlmMessage[];
}
