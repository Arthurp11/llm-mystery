import type { ClueId, SuspectId } from './shared/identifiers.js';

/**
 * De onde a pista vem:
 * - "scene": objeto no cenário, descoberto ao EXAMINAR.
 * - "testimony": algo que um suspeito sabe, descoberto ao INTERROGÁ-LO.
 *
 * Isso é um "discriminated union": o campo `kind` diz qual formato o objeto tem,
 * e o TypeScript entende isso dentro de um `if`/`switch`.
 */
export type ClueSource =
  | { readonly kind: 'scene'; readonly location: string }
  | { readonly kind: 'testimony'; readonly suspectId: SuspectId };

export interface Clue {
  readonly id: ClueId;
  readonly title: string;
  readonly description: string;
  readonly source: ClueSource;
  /** Suspeitos para quem a pista aponta (pode incluir pistas falsas). */
  readonly implicates: readonly SuspectId[];
}
