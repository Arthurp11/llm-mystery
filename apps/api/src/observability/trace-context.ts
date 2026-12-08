import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

/**
 * CONTEXTO ASSÍNCRONO do trace: cada pedido HTTP ganha um id, e tudo o que roda
 * "dentro" dele (o caso de uso, o diálogo, as chamadas ao LLM) enxerga o mesmo
 * id, sem passá-lo de função em função. É o que liga, no trace, o classificador
 * e a fala de UMA pergunta do jogador.
 */
const store = new AsyncLocalStorage<{ traceId: string }>();

export const currentTraceId = (): string | null => store.getStore()?.traceId ?? null;

/** Roda `fn` dentro de um trace novo. */
export function withTrace<T>(fn: () => T): T {
  return store.run({ traceId: randomUUID().slice(0, 8) }, fn);
}
