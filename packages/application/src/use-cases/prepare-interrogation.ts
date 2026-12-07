import { ok, type InvestigationId, type Result, type SuspectId } from '@mystery/domain';
import type { ApplicationError } from '../errors.js';
import type { InvestigationRepository, MysteryCaseRepository } from '../ports/repositories.js';
import type { SuspectDialogue } from '../ports/suspect-dialogue.js';
import { loadInvestigation } from './load-investigation.js';

/**
 * CASO DE USO: o jogador abriu a conversa com um suspeito.
 *
 * Enquanto ele digita, o diálogo pode adiantar o trabalho que não depende da
 * pergunta (ver `SuspectDialogue.warmUp`). Não muda o estado da partida, não
 * gasta pergunta e não salva nada: é só uma otimização de tempo de resposta.
 */
export class PrepareInterrogation {
  constructor(
    private readonly deps: {
      cases: MysteryCaseRepository;
      investigations: InvestigationRepository;
      dialogue: SuspectDialogue;
    },
  ) {}

  async execute(input: {
    investigationId: InvestigationId;
    suspectId: SuspectId;
  }): Promise<Result<void, ApplicationError>> {
    const loaded = await loadInvestigation(this.deps, input.investigationId);
    if (!loaded.ok) return loaded;
    const { investigation, mysteryCase } = loaded.value;

    // A regra é do domínio (a mesma que vale para perguntar).
    const talk = investigation.checkCanTalkTo(mysteryCase, input.suspectId);
    if (!talk.ok) {
      // Partida encerrada ou sem perguntas: não há o que adiantar, e não é erro
      // (o jogador só abriu a conversa; quem avisa é a pergunta, se ele tentar).
      const nothingToPrepare =
        talk.error === 'INVESTIGATION_CLOSED' || talk.error === 'NO_QUESTIONS_LEFT';
      return nothingToPrepare ? ok(undefined) : talk;
    }
    const suspect = talk.value;
    if (!this.deps.dialogue.warmUp) return ok(undefined);

    await this.deps.dialogue.warmUp({
      caseId: mysteryCase.id,
      briefing: {
        title: mysteryCase.title,
        victim: mysteryCase.victim,
        summary: mysteryCase.summary,
      },
      suspect,
      history: investigation.historyWith(suspect.id),
      knownClues: mysteryCase.testimonyCluesOf(suspect.id),
    });
    return ok(undefined);
  }
}
