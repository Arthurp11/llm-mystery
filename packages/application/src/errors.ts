import type { InvestigationError } from '@mystery/domain';

/** Erros que a aplicação pode devolver: os do domínio + os de "não encontrado". */
export type ApplicationError =
  InvestigationError | 'CASE_NOT_FOUND' | 'INVESTIGATION_NOT_FOUND' | 'CONFLICT';
