import type { ApplicationError } from '@mystery/application';

/**
 * Traduz um erro de NEGÓCIO em um status HTTP. Fica num lugar só.
 *
 * - 404: o recurso da URL não existe.
 * - 409: a ação conflita com o ESTADO atual da partida (tente outra coisa).
 * - 422: o pedido está bem formado, mas inválido para as regras do jogo.
 * - 500: inconsistência interna (bug), nunca culpa do jogador.
 */
export function statusFor(error: ApplicationError): number {
  switch (error) {
    case 'CASE_NOT_FOUND':
    case 'INVESTIGATION_NOT_FOUND':
      return 404;

    case 'NO_QUESTIONS_LEFT':
    case 'REPEATED_QUESTION':
    case 'NOT_ENOUGH_CLUES':
    case 'INVESTIGATION_CLOSED':
    case 'CONFLICT':
      return 409;

    case 'UNKNOWN_SUSPECT':
    case 'UNKNOWN_CLUE':
    case 'CLUE_NOT_EXAMINABLE':
    case 'EMPTY_QUESTION':
    case 'QUESTION_TOO_LONG':
    case 'EMPTY_REASONING':
      return 422;

    case 'CASE_MISMATCH':
      return 500;

    default:
      // EXHAUSTIVE CHECK: se alguém criar um erro novo no domínio e esquecer de
      // mapeá-lo aqui, `error` não será `never` e o TypeScript recusa compilar.
      return assertNever(error);
  }
}

function assertNever(value: never): never {
  throw new Error(`Erro não mapeado: ${String(value)}`);
}
