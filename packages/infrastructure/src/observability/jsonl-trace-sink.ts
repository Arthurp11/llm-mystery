import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Span, TraceSink } from '@mystery/ai';

/**
 * ADAPTER do port TraceSink: uma linha JSON por span (JSONL), no fim de um arquivo.
 *
 * Por que arquivo e não Langfuse/Jaeger? Rodam como mais containers, e a RAM
 * do Mac já é o gargalo (LIMITACOES.md, item 10). JSONL é o formato que essas
 * ferramentas importam; trocar o destino é trocar este adapter.
 *
 * Escrita em fila e sem esperar: observar nunca pode atrasar a resposta ao
 * jogador. Falhou ao gravar? Avisa uma vez e segue.
 */
export class JsonlTraceSink implements TraceSink {
  private readonly path: string;
  private queue: Promise<void>;
  private warned = false;

  constructor(file: URL) {
    this.path = fileURLToPath(file);
    this.queue = mkdir(dirname(this.path), { recursive: true }).then(() => undefined);
  }

  record(span: Span): void {
    this.queue = this.queue
      .then(() => appendFile(this.path, `${JSON.stringify(span)}\n`))
      .catch((error: unknown) => {
        if (!this.warned) console.warn('[traces] não foi possível gravar:', error);
        this.warned = true;
      });
  }

  /** Espera as gravações pendentes (para scripts que terminam logo em seguida). */
  flush(): Promise<void> {
    return this.queue;
  }
}
