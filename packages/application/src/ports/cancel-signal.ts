/**
 * O MÍNIMO de um AbortSignal de que o núcleo precisa para CANCELAR um trabalho.
 *
 * Por que não usar `AbortSignal` direto? Ele vem do ambiente (navegador ou
 * Node), e `domain`/`application`/`ai` são puros: não carregam os tipos de
 * plataforma nenhuma. Então o núcleo declara só o que usa (é a mesma ideia
 * dos ports), e o `AbortSignal` de verdade, criado na API, encaixa nesta forma.
 */
export interface CancelSignal {
  readonly aborted: boolean;
  readonly reason: unknown;
  /** Lança o `reason` se já foi cancelado. */
  throwIfAborted(): void;
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void;
}
