/**
 * Identificadores como VALUE OBJECTS com "branded types".
 *
 * Problema: se todo id for `string`, nada impede passar um ClueId onde se espera
 * um SuspectId — o compilador aceita e o bug só aparece em runtime.
 * Solução: a "marca" (brand) torna cada tipo de id incompatível com os outros,
 * sem custo nenhum em runtime (continua sendo uma string).
 *
 * Cada id é validado na criação: um id inválido nunca chega a existir.
 */
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

export type CaseId = Brand<string, 'CaseId'>;
export type SuspectId = Brand<string, 'SuspectId'>;
export type ClueId = Brand<string, 'ClueId'>;
export type InvestigationId = Brand<string, 'InvestigationId'>;

/** Formato "kebab-case": letras minúsculas, números e hífens (ex.: "dardo-de-visco"). */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class InvalidIdentifierError extends Error {
  constructor(kind: string, value: string) {
    super(`${kind} inválido: "${value}"`);
    this.name = 'InvalidIdentifierError';
  }
}

function slug<T extends string>(kind: string, value: string): T {
  if (!SLUG.test(value)) throw new InvalidIdentifierError(kind, value);
  return value as T;
}

// Mesmo nome para o tipo e para a função "construtora": o TypeScript permite,
// e fica natural de usar: `const id: SuspectId = SuspectId('loki')`.
export const CaseId = (value: string): CaseId => slug<CaseId>('CaseId', value);
export const SuspectId = (value: string): SuspectId => slug<SuspectId>('SuspectId', value);
export const ClueId = (value: string): ClueId => slug<ClueId>('ClueId', value);

export const InvestigationId = (value: string): InvestigationId => {
  if (value.trim() === '') throw new InvalidIdentifierError('InvestigationId', value);
  return value as InvestigationId;
};
