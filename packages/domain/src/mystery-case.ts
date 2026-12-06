import type { Clue } from './clue.js';
import type { Suspect } from './suspect.js';
import { INVESTIGATION_RULES } from './rules.js';
import type { CaseId, ClueId, SuspectId } from './shared/identifiers.js';

export class InvalidCaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCaseError';
  }
}

export interface MysteryCaseProps {
  readonly id: CaseId;
  /**
   * Tema visual/mitológico (ex.: "norse", "egyptian"). O domínio não sabe o que
   * isso significa; é só um rótulo que o jogo usa para escolher mapa, sprites e lore.
   */
  readonly themeId: string;
  readonly title: string;
  readonly victim: string;
  readonly summary: string;
  readonly culpritId: SuspectId;
  readonly suspects: readonly Suspect[];
  readonly clues: readonly Clue[];
}

/**
 * O mistério em si: a "verdade" escrita pelo autor do caso.
 * Não muda durante a partida (quem muda é a Investigation).
 *
 * O construtor é privado: a única forma de criar é `MysteryCase.create`,
 * que verifica as INVARIANTES. Se o conteúdo do caso estiver errado
 * (ex.: culpado que não é suspeito), falha na hora — é um bug de conteúdo,
 * por isso lança exceção em vez de retornar Result.
 */
export class MysteryCase {
  private constructor(private readonly props: MysteryCaseProps) {}

  static create(props: MysteryCaseProps): MysteryCase {
    const suspectIds = new Set(props.suspects.map((s) => s.id));
    const clueIds = new Set(props.clues.map((c) => c.id));

    if (props.themeId.trim() === '') {
      throw new InvalidCaseError('O caso precisa de um tema.');
    }
    if (props.suspects.length < 2) {
      throw new InvalidCaseError('Um caso precisa de pelo menos 2 suspeitos.');
    }
    if (suspectIds.size !== props.suspects.length) {
      throw new InvalidCaseError('Ids de suspeitos duplicados.');
    }
    if (clueIds.size !== props.clues.length) {
      throw new InvalidCaseError('Ids de pistas duplicados.');
    }
    if (!suspectIds.has(props.culpritId)) {
      throw new InvalidCaseError(`O culpado "${props.culpritId}" não está entre os suspeitos.`);
    }
    if (props.clues.length < INVESTIGATION_RULES.minCluesToAccuse) {
      throw new InvalidCaseError('O caso não tem pistas suficientes para ser resolvido.');
    }
    for (const clue of props.clues) {
      if (clue.source.kind === 'testimony' && !suspectIds.has(clue.source.suspectId)) {
        throw new InvalidCaseError(`Pista "${clue.id}" vem de um suspeito inexistente.`);
      }
      const unknown = clue.implicates.find((id) => !suspectIds.has(id));
      if (unknown) {
        throw new InvalidCaseError(
          `Pista "${clue.id}" aponta para suspeito inexistente "${unknown}".`,
        );
      }
    }

    return new MysteryCase(props);
  }

  get id(): CaseId {
    return this.props.id;
  }
  get themeId(): string {
    return this.props.themeId;
  }
  get title(): string {
    return this.props.title;
  }
  get victim(): string {
    return this.props.victim;
  }
  get summary(): string {
    return this.props.summary;
  }
  get suspects(): readonly Suspect[] {
    return this.props.suspects;
  }
  get clues(): readonly Clue[] {
    return this.props.clues;
  }

  findSuspect(id: SuspectId): Suspect | undefined {
    return this.props.suspects.find((s) => s.id === id);
  }

  findClue(id: ClueId): Clue | undefined {
    return this.props.clues.find((c) => c.id === id);
  }

  /** Pistas que um suspeito pode revelar no interrogatório. */
  testimonyCluesOf(suspectId: SuspectId): readonly Clue[] {
    return this.props.clues.filter(
      (c) => c.source.kind === 'testimony' && c.source.suspectId === suspectId,
    );
  }

  /** Única forma de "perguntar" quem é o culpado: sim/não, sem expor o id. */
  isCulprit(id: SuspectId): boolean {
    return this.props.culpritId === id;
  }

  /** Só usado ao fim da partida, para revelar a verdade. */
  get culprit(): Suspect {
    // create() garante que o culpado existe, então o "!" é seguro aqui.
    return this.findSuspect(this.props.culpritId)!;
  }
}
