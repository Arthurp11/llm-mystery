/**
 * TEST DOUBLES: implementações mínimas dos ports, só para testes.
 * É aqui que o DIP se paga: testamos todos os casos de uso sem banco e sem IA.
 */
import {
  err,
  Investigation,
  ok,
  type CaseId,
  type InvestigationId,
  type MysteryCase,
} from '@mystery/domain';
import type { IdGenerator } from '../ports/id-generator.js';
import type { RandomSource } from '../ports/random-source.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import type {
  SuspectDialogue,
  SuspectDialogueInput,
  SuspectDialogueOptions,
  SuspectDialogueOutput,
  SuspectWarmUpInput,
} from '../ports/suspect-dialogue.js';

export class FakeCaseRepository implements MysteryCaseRepository {
  constructor(private readonly cases: MysteryCase[]) {}
  async findById(id: CaseId) {
    return this.cases.find((c) => c.id === id) ?? null;
  }
  async listIds() {
    return this.cases.map((c) => c.id);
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
    const storedVersion = this.saved.get(investigation.id)?.version ?? 0;
    if (storedVersion !== investigation.version) return err('CONFLICT' as const);
    this.saveCount++;
    this.saved.set(investigation.id, {
      ...investigation.toSnapshot(),
      version: investigation.version + 1,
    });
    return ok(undefined);
  }
}

export class SequentialIds implements IdGenerator {
  private n = 0;
  next() {
    return `inv-${++this.n}`;
  }
}

/** "Sorteio" previsível: devolve os números dados, em ordem (e repete o último). */
export class FixedRandom implements RandomSource {
  private i = 0;
  constructor(private readonly values: readonly number[]) {}
  next() {
    const value = this.values[Math.min(this.i, this.values.length - 1)] ?? 0;
    this.i++;
    return value;
  }
}

/** Dublê que grava o que recebeu e devolve uma resposta programada. */
export class ScriptedDialogue implements SuspectDialogue {
  readonly calls: SuspectDialogueInput[] = [];
  readonly warmUps: SuspectWarmUpInput[] = [];
  constructor(
    public reply: SuspectDialogueOutput = { answer: 'Não sei de nada.', revealedClueId: null },
  ) {}

  /** Se pedirem streaming, "fala" a resposta palavra por palavra antes de devolver. */
  async respond(input: SuspectDialogueInput, options?: SuspectDialogueOptions) {
    this.calls.push(input);
    for (const word of this.reply.answer.split(/(?<= )/)) options?.onAnswerDelta?.(word);
    return this.reply;
  }

  async warmUp(input: SuspectWarmUpInput) {
    this.warmUps.push(input);
  }
}
