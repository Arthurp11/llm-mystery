import type { KnowledgeBase, KnowledgeQuery, KnowledgeSnippet } from '@mystery/application';
import { LlmError } from '@mystery/ai';

/**
 * DECORATOR: a memória do suspeito é um ENRIQUECIMENTO, não um requisito.
 *
 * Se o Postgres ou o modelo de embeddings estiverem fora, o suspeito responde
 * sem as lembranças (como na Fase 3), em vez de o jogo cair no roteiro fixo
 * ou travar. A falha vai para o log, para alguém perceber.
 *
 * Como no FallbackSuspectDialogue, só engolimos falhas de INFRAESTRUTURA
 * (modelo, rede, banco). Um bug no nosso código continua estourando.
 */
export class FailSoftKnowledgeBase implements KnowledgeBase {
  constructor(
    private readonly inner: KnowledgeBase,
    private readonly onFailure: (error: unknown) => void = () => {},
  ) {}

  async search(query: KnowledgeQuery): Promise<readonly KnowledgeSnippet[]> {
    try {
      return await this.inner.search(query);
    } catch (error) {
      if (!isInfrastructureFailure(error)) throw error;
      this.onFailure(error);
      return [];
    }
  }
}

/**
 * LlmError = embedder fora do ar. Erros com `code` de texto vêm do banco ou da
 * rede: SQLSTATE do Postgres ('42P01' = tabela não existe, ex.: faltou migrar)
 * ou do Node ('ECONNREFUSED' = Postgres desligado, 'CONNECT_TIMEOUT').
 */
function isInfrastructureFailure(error: unknown): boolean {
  if (error instanceof LlmError) return true;
  return error instanceof Error && typeof (error as Error & { code?: unknown }).code === 'string';
}
