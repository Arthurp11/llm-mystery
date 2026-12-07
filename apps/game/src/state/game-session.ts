import type {
  AccuseResponse,
  ClueView,
  ExamineResponse,
  InterrogateResponse,
  StartInvestigationResponse,
  SuspectView,
} from '@mystery/contracts';

export interface DialogueLine {
  readonly question: string;
  readonly answer: string;
  /** Reação do suspeito ao responder (ex.: "nervoso"), se a API informou. */
  readonly emotion: string | null;
}

/**
 * Estado da partida NO CLIENTE.
 *
 * Só guarda o que a API devolveu: a fonte da verdade é o servidor.
 * O cliente nunca decide se pode acusar ou quantas perguntas restam;
 * ele só exibe. Assim ninguém "trapaceia" mudando variáveis no console.
 */
export class GameSession {
  private readonly clues: ClueView[] = [];
  private readonly dialogues = new Map<string, DialogueLine[]>();
  private remaining: number;
  private verdict: AccuseResponse | null = null;

  constructor(readonly start: StartInvestigationResponse) {
    this.remaining = start.maxQuestions;
  }

  get investigationId(): string {
    return this.start.investigationId;
  }
  get caseId(): string {
    return this.start.caseId;
  }
  get themeId(): string {
    return this.start.themeId;
  }
  get suspects(): readonly SuspectView[] {
    return this.start.suspects;
  }
  get discoveredClues(): readonly ClueView[] {
    return this.clues;
  }
  get minCluesToAccuse(): number {
    return this.start.minCluesToAccuse;
  }
  get remainingQuestions(): number {
    return this.remaining;
  }
  get result(): AccuseResponse | null {
    return this.verdict;
  }

  suspect(id: string): SuspectView | undefined {
    return this.start.suspects.find((s) => s.id === id);
  }

  dialogueWith(suspectId: string): readonly DialogueLine[] {
    return this.dialogues.get(suspectId) ?? [];
  }

  /** Registra a resposta da API. Devolve a pista nova, se houver. */
  recordInterrogation(
    suspectId: string,
    question: string,
    res: InterrogateResponse,
  ): ClueView | null {
    const lines = this.dialogues.get(suspectId) ?? [];
    lines.push({ question, answer: res.answer, emotion: res.emotion });
    this.dialogues.set(suspectId, lines);
    this.remaining = res.remainingQuestions;
    return res.newClue ? this.addClue(res.newClue) : null;
  }

  recordExamination(res: ExamineResponse): void {
    this.addClue(res.clue);
  }

  recordVerdict(res: AccuseResponse): void {
    this.verdict = res;
  }

  private addClue(clue: ClueView): ClueView {
    if (!this.clues.some((c) => c.id === clue.id)) this.clues.push(clue);
    return clue;
  }
}
