import type { Clue, MysteryCase, Suspect } from '@mystery/domain';

/**
 * VIEWS: o que pode sair da aplicação para o jogador.
 *
 * Nunca devolvemos entidades direto: o Suspect tem `secret` e o caso tem o culpado.
 * Mapear explicitamente para uma view garante que um campo sensível novo
 * não vaze por acidente (o vazamento teria que ser escrito de propósito aqui).
 */
export interface SuspectView {
  readonly id: string;
  readonly name: string;
  readonly role: string;
}

export interface ClueView {
  readonly id: string;
  readonly title: string;
  readonly description: string;
}

export const toSuspectView = (s: Suspect): SuspectView => ({
  id: s.id,
  name: s.name,
  role: s.role,
});

export const toClueView = (c: Clue): ClueView => ({
  id: c.id,
  title: c.title,
  description: c.description,
});

export const toSceneClueViews = (mysteryCase: MysteryCase) =>
  mysteryCase.clues
    .filter((c) => c.source.kind === 'scene')
    .map((c) => ({ id: c.id, location: c.source.kind === 'scene' ? c.source.location : '' }));
