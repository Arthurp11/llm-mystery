import type {
  KnowledgeSnippet,
  SuspectDialogueInput,
  SuspectWarmUpInput,
} from '@mystery/application';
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
  /**
   * Só o começo do prompt que NÃO depende da pergunta (o fixo e o histórico),
   * para aquecer o cache de prefixo. Só faz sentido se esse começo vier primeiro.
   */
  buildWarmUp?(
    input: SuspectWarmUpInput,
    historyWindow: number,
    summary?: string | null,
  ): LlmMessage[];
}
