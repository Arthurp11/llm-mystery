import type { CancelSignal } from '@mystery/application';

/**
 * Junta vários sinais de cancelamento num `AbortSignal` de verdade (o que o
 * `fetch` entende): cancela quando QUALQUER um cancelar, com o motivo dele.
 * Ex.: "o jogador saiu" OU "passou do prazo".
 */
export function anySignal(...signals: (CancelSignal | undefined)[]): AbortSignal | undefined {
  const real = signals.filter((s) => s !== undefined).map(toAbortSignal);
  if (real.length <= 1) return real[0];
  return AbortSignal.any(real);
}

/** O núcleo só conhece a forma mínima (CancelSignal); aqui viramos o objeto da plataforma. */
function toAbortSignal(signal: CancelSignal): AbortSignal {
  if (signal instanceof AbortSignal) return signal;
  const controller = new AbortController();
  if (signal.aborted) controller.abort(signal.reason);
  else signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
  return controller.signal;
}
