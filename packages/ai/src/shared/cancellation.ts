import type { CancelSignal } from '@mystery/application';

/**
 * Um CancelSignal feito à mão. O pacote `ai` é puro (sem `AbortController`,
 * que é da plataforma), mas só precisa da FORMA do port; a infraestrutura a
 * converte num AbortSignal de verdade para o `fetch`.
 */
export class Cancellation implements CancelSignal {
  aborted = false;
  reason: unknown = undefined;
  private listeners: (() => void)[] = [];

  throwIfAborted(): void {
    if (this.aborted) throw this.reason;
  }

  addEventListener(_type: 'abort', listener: () => void): void {
    this.listeners.push(listener);
  }

  abort(reason: unknown): void {
    if (this.aborted) return;
    this.aborted = true;
    this.reason = reason;
    this.listeners.splice(0).forEach((listener) => listener());
  }
}
