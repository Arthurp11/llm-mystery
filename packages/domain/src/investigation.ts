import type { Clue } from './clue.js';
import type { MysteryCase } from './mystery-case.js';
import { INVESTIGATION_RULES } from './rules.js';
import type { CaseId, ClueId, InvestigationId, SuspectId } from './shared/identifiers.js';
import { err, ok, type Result } from './shared/result.js';
import type { Suspect } from './suspect.js';

export type InvestigationStatus = 'in_progress' | 'solved' | 'failed';

export interface Interrogation {
  readonly suspectId: SuspectId;
  readonly question: string;
  readonly answer: string;
}

export interface Accusation {
  readonly suspectId: SuspectId;
  readonly reasoning: string;
  readonly correct: boolean;
}

/**
 * Erros ESPERADOS de regra de negócio. Cada um vira uma mensagem amigável
 * na interface (Fase 2) — o domínio só diz O QUE deu errado, não COMO exibir.
 */
export type InvestigationError =
  | 'CASE_MISMATCH'
  | 'INVESTIGATION_CLOSED'
  | 'UNKNOWN_SUSPECT'
  | 'UNKNOWN_CLUE'
  | 'CLUE_NOT_EXAMINABLE'
  | 'EMPTY_QUESTION'
  | 'QUESTION_TOO_LONG'
  | 'NO_QUESTIONS_LEFT'
  | 'REPEATED_QUESTION'
  | 'NOT_ENOUGH_CLUES'
  | 'EMPTY_REASONING';

/**
 * Formato "plano" (só dados) do estado, usado para salvar e restaurar.
 * O repositório guarda isso; ele não precisa conhecer a classe.
 */
export interface InvestigationSnapshot {
  readonly id: InvestigationId;
  readonly caseId: CaseId;
  readonly discoveredClueIds: readonly ClueId[];
  readonly interrogations: readonly Interrogation[];
  readonly accusation: Accusation | null;
  readonly status: InvestigationStatus;
  /**
   * OPTIMISTIC LOCKING: quantas vezes a partida já foi salva.
   * O repositório só aceita salvar se a versão no banco ainda for esta;
   * se outra requisição salvou antes, o save é recusado (CONFLICT).
   */
  readonly version: number;
}

/**
 * AGGREGATE ROOT: a partida de um jogador.
 *
 * Todo o estado é privado. A única forma de mudá-lo é pelos métodos
 * (interrogate, examineClue, accuse), que checam as regras antes.
 * Assim é IMPOSSÍVEL, por exemplo, acusar duas vezes ou passar de 15 perguntas
 * — não importa se quem chama é o Phaser, a API ou o servidor MCP.
 */
export class Investigation {
  private discoveredClueIds: ClueId[];
  private interrogations: Interrogation[];
  private accusation: Accusation | null;
  private status: InvestigationStatus;
  /** Versão com que a partida foi carregada (ver InvestigationSnapshot.version). */
  readonly version: number;

  private constructor(
    readonly id: InvestigationId,
    readonly caseId: CaseId,
    state: Omit<InvestigationSnapshot, 'id' | 'caseId'>,
  ) {
    this.discoveredClueIds = [...state.discoveredClueIds];
    this.interrogations = [...state.interrogations];
    this.accusation = state.accusation;
    this.status = state.status;
    this.version = state.version;
  }

  /** Começa uma partida nova. */
  static start(id: InvestigationId, mysteryCase: MysteryCase): Investigation {
    return new Investigation(id, mysteryCase.id, {
      discoveredClueIds: [],
      interrogations: [],
      accusation: null,
      status: 'in_progress',
      version: 0,
    });
  }

  /** Reconstrói uma partida salva (usado pelos repositórios). */
  static restore(snapshot: InvestigationSnapshot): Investigation {
    return new Investigation(snapshot.id, snapshot.caseId, snapshot);
  }

  toSnapshot(): InvestigationSnapshot {
    // Cópias: quem recebe o snapshot não consegue alterar o estado interno.
    return {
      id: this.id,
      caseId: this.caseId,
      discoveredClueIds: [...this.discoveredClueIds],
      interrogations: [...this.interrogations],
      accusation: this.accusation,
      status: this.status,
      version: this.version,
    };
  }

  // ---------- Leitura ----------

  get currentStatus(): InvestigationStatus {
    return this.status;
  }

  get remainingQuestions(): number {
    return INVESTIGATION_RULES.maxInterrogations - this.interrogations.length;
  }

  get discoveredClues(): readonly ClueId[] {
    return [...this.discoveredClueIds];
  }

  /** Histórico de perguntas a um suspeito (vira "memória" do NPC na Fase 5). */
  historyWith(suspectId: SuspectId): readonly Interrogation[] {
    return this.interrogations.filter((i) => i.suspectId === suspectId);
  }

  // ---------- Comandos ----------

  /**
   * Checa se ainda dá para conversar com este suspeito, ANTES de existir uma
   * pergunta: partida aberta, suspeito do caso, perguntas sobrando.
   * (Usado para adiantar trabalho quando o jogador abre a conversa.)
   */
  checkCanTalkTo(
    mysteryCase: MysteryCase,
    suspectId: SuspectId,
  ): Result<Suspect, InvestigationError> {
    const open = this.ensureOpenFor(mysteryCase);
    if (!open.ok) return open;

    const suspect = mysteryCase.findSuspect(suspectId);
    if (!suspect) return err('UNKNOWN_SUSPECT');
    if (this.remainingQuestions <= 0) return err('NO_QUESTIONS_LEFT');
    return ok(suspect);
  }

  /**
   * Checa se a pergunta é permitida SEM registrar nada.
   *
   * Existe separado de `interrogate` por um motivo prático: o caso de uso
   * valida ANTES de chamar o LLM (que é lento e custa tokens). Não faz sentido
   * gastar uma chamada de IA para depois descobrir que as perguntas acabaram.
   */
  checkCanInterrogate(
    mysteryCase: MysteryCase,
    suspectId: SuspectId,
    question: string,
  ): Result<Suspect, InvestigationError> {
    // As regras de "ainda dá para conversar" ficam num lugar só.
    const talk = this.checkCanTalkTo(mysteryCase, suspectId);
    if (!talk.ok) return talk;
    const suspect = talk.value;

    // Normaliza UMA vez e usa para tudo: "?" ou "🤔" sozinhos não têm conteúdo.
    const normalized = normalizeQuestion(question);
    if (normalized === '') return err('EMPTY_QUESTION');
    if (question.trim().length > INVESTIGATION_RULES.maxQuestionLength) {
      return err('QUESTION_TOO_LONG');
    }

    const alreadyAsked = this.historyWith(suspectId).some(
      (past) => normalizeQuestion(past.question) === normalized,
    );
    if (alreadyAsked) return err('REPEATED_QUESTION');

    return ok(suspect);
  }

  /**
   * Registra pergunta e resposta. Se a resposta revelou uma pista, ela só é
   * aceita se for mesmo um testemunho DESTE suspeito.
   *
   * Isso é um guardrail de domínio: na Fase 3 quem diz "revelei a pista X"
   * é o LLM, que pode alucinar. O domínio não confia cegamente na IA.
   */
  interrogate(
    mysteryCase: MysteryCase,
    input: {
      suspectId: SuspectId;
      question: string;
      answer: string;
      revealedClueId: ClueId | null;
    },
  ): Result<{ newClue: Clue | null }, InvestigationError> {
    const allowed = this.checkCanInterrogate(mysteryCase, input.suspectId, input.question);
    if (!allowed.ok) return allowed;

    this.interrogations.push({
      suspectId: input.suspectId,
      question: input.question.trim(),
      answer: input.answer,
    });

    const revealed = input.revealedClueId ? mysteryCase.findClue(input.revealedClueId) : undefined;
    const isOwnTestimony =
      revealed?.source.kind === 'testimony' && revealed.source.suspectId === input.suspectId;

    if (revealed && isOwnTestimony && this.discover(revealed.id)) {
      return ok({ newClue: revealed });
    }
    return ok({ newClue: null });
  }

  /** Examina uma pista do cenário. Examinar de novo não é erro (idempotente). */
  examineClue(
    mysteryCase: MysteryCase,
    clueId: ClueId,
  ): Result<{ clue: Clue; isNew: boolean }, InvestigationError> {
    const open = this.ensureOpenFor(mysteryCase);
    if (!open.ok) return open;

    const clue = mysteryCase.findClue(clueId);
    if (!clue) return err('UNKNOWN_CLUE');
    if (clue.source.kind !== 'scene') return err('CLUE_NOT_EXAMINABLE');

    return ok({ clue, isNew: this.discover(clue.id) });
  }

  /** Acusação final. Regra do jogo: errou, perdeu. */
  accuse(
    mysteryCase: MysteryCase,
    input: { suspectId: SuspectId; reasoning: string },
  ): Result<{ correct: boolean }, InvestigationError> {
    const open = this.ensureOpenFor(mysteryCase);
    if (!open.ok) return open;

    if (!mysteryCase.findSuspect(input.suspectId)) return err('UNKNOWN_SUSPECT');
    if (this.discoveredClueIds.length < INVESTIGATION_RULES.minCluesToAccuse) {
      return err('NOT_ENOUGH_CLUES');
    }
    const reasoning = input.reasoning.trim();
    if (reasoning === '') return err('EMPTY_REASONING');

    const correct = mysteryCase.isCulprit(input.suspectId);
    this.accusation = { suspectId: input.suspectId, reasoning, correct };
    this.status = correct ? 'solved' : 'failed';

    return ok({ correct });
  }

  // ---------- Auxiliares privados ----------

  private ensureOpenFor(mysteryCase: MysteryCase): Result<void, InvestigationError> {
    if (mysteryCase.id !== this.caseId) return err('CASE_MISMATCH');
    if (this.status !== 'in_progress') return err('INVESTIGATION_CLOSED');
    return ok(undefined);
  }

  /** Marca a pista como descoberta. Retorna true se ela era nova. */
  private discover(clueId: ClueId): boolean {
    if (this.discoveredClueIds.includes(clueId)) return false;
    this.discoveredClueIds.push(clueId);
    return true;
  }
}

/**
 * Reduz a pergunta à sua "essência" para detectar perguntas vazias e repetidas.
 *
 * 1. NFC: o mesmo "ê" pode vir como 1 caractere ou como "e" + acento combinante
 *    (alguns teclados e o "colar" do macOS/iOS geram a segunda forma). NFC unifica.
 * 2. Minúsculas.
 * 3. Remove pontuação (\p{P}), símbolos/emoji (\p{S}) e caracteres invisíveis
 *    que montam emojis compostos: ZWJ e outros de formatação (\p{Cf}) e
 *    seletores de variação (U+FE00 a U+FE0F, o "️" de "❤️").
 * 4. Junta espaços repetidos.
 *
 * Acentos são mantidos: "está" e "esta" são palavras diferentes em português.
 */
function normalizeQuestion(question: string): string {
  return question
    .normalize('NFC')
    .toLocaleLowerCase('pt-BR')
    .replace(/[\p{P}\p{S}\p{Cf}\uFE00-\uFE0F]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
