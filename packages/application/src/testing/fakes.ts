/**
 * TEST DOUBLES: implementações mínimas dos ports, só para testes.
 * É aqui que o DIP se paga: testamos todos os casos de uso sem banco e sem IA.
 */
import {
  Investigation,
  type CaseId,
  type InvestigationId,
  type MysteryCase,
} from '@mystery/domain';
import type { IdGenerator } from '../ports/id-generator.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import type {
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOutput,
} from '../ports/suspect-dialogue.js';

export class FakeCaseRepository implements MysteryCaseRepository {
  constructor(private readonly cases: MysteryCase[]) {}
  async findById(id: CaseId) {
    return this.cases.find((c) => c.id === id) ?? null;
  }
}

export class FakeInvestigationRepository implements InvestigationRepository {
  // Guarda SNAPSHOTS, não o objeto: simula um banco de verdade, em que
  // alterar o objeto em memória sem chamar save() não persiste nada.
  readonly saved = new Map<string, ReturnType<Investigation['toSnapshot']>>();
  saveCount = 0;

  async findById(id: InvestigationId) {
    const snapshot = this.saved.get(id);
    return snapshot ? Investigation.restore(snapshot) : null;
  }
  async save(investigation: Investigation) {
    this.saveCount++;
    this.saved.set(investigation.id, investigation.toSnapshot());
  }
}

export class SequentialIds implements IdGenerator {
  private n = 0;
  next() {
    return `inv-${++this.n}`;
  }
}

/** Dublê que grava o que recebeu e devolve uma resposta programada. */
export class ScriptedDialogue implements SuspectDialogue {
  readonly calls: SuspectDialogueInput[] = [];
  constructor(
    public reply: SuspectDialogueOutput = { answer: 'Não sei de nada.', revealedClueId: null },
  ) {}

  async respond(input: SuspectDialogueInput) {
    this.calls.push(input);
    return this.reply;
  }
}
