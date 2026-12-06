/**
 * Caso pequeno e previsível para TESTES (não é o caso real do jogo).
 * Exportado em "@mystery/domain/testing" para outros pacotes reutilizarem.
 */
import type { Clue } from '../clue.js';
import { MysteryCase, type MysteryCaseProps } from '../mystery-case.js';
import { CaseId, ClueId, SuspectId } from '../shared/identifiers.js';
import type { Suspect } from '../suspect.js';

export const ids = {
  case: CaseId('test-case'),
  loki: SuspectId('loki'),
  hodr: SuspectId('hodr'),
  sceneClue: ClueId('mistletoe-dart'),
  otherSceneClue: ClueId('red-hair'),
  lokiTestimony: ClueId('loki-alibi'),
  hodrTestimony: ClueId('guided-hand'),
};

export const suspect = (id: SuspectId, overrides: Partial<Suspect> = {}): Suspect => ({
  id,
  name: id.toUpperCase(),
  role: 'deus',
  personality: 'neutro',
  coverStory: `versão pública de ${id}`,
  secret: `segredo de ${id}`,
  ...overrides,
});

export const sceneClue = (id: ClueId, implicates: SuspectId[] = []): Clue => ({
  id,
  title: id,
  description: `descrição de ${id}`,
  source: { kind: 'scene', location: 'salão' },
  implicates,
});

export const testimonyClue = (id: ClueId, from: SuspectId, implicates: SuspectId[] = []): Clue => ({
  id,
  title: id,
  description: `descrição de ${id}`,
  source: { kind: 'testimony', suspectId: from },
  implicates,
});

export const caseProps = (overrides: Partial<MysteryCaseProps> = {}): MysteryCaseProps => ({
  id: ids.case,
  themeId: 'test-theme',
  title: 'Caso de teste',
  victim: 'Baldr',
  summary: 'Resumo',
  culpritId: ids.loki,
  suspects: [suspect(ids.loki), suspect(ids.hodr)],
  clues: [
    sceneClue(ids.sceneClue, [ids.loki]),
    sceneClue(ids.otherSceneClue, [ids.loki]),
    testimonyClue(ids.lokiTestimony, ids.loki, [ids.hodr]),
    testimonyClue(ids.hodrTestimony, ids.hodr, [ids.loki]),
  ],
  ...overrides,
});

export const buildCase = (overrides: Partial<MysteryCaseProps> = {}): MysteryCase =>
  MysteryCase.create(caseProps(overrides));
