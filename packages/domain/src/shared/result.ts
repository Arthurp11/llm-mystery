/**
 * Result<T, E>: representa um resultado que pode dar certo (ok) ou errado (err).
 *
 * Usamos para erros ESPERADOS de regra de negócio ("ainda não pode acusar").
 * Como é um union type, o TypeScript obriga quem chama a checar `result.ok`
 * antes de acessar `value` — o erro não pode ser ignorado sem querer.
 *
 * Exceções ficam para o que é inesperado (bug, dado corrompido).
 */
export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E> = { readonly ok: false; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });
