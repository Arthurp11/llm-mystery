import type { SuspectId } from './shared/identifiers.js';

/**
 * Um suspeito do caso. É uma ENTIDADE (tem identidade: o id),
 * mas não tem comportamento próprio, então um tipo readonly basta —
 * nem tudo precisa ser classe.
 */
export interface Suspect {
  readonly id: SuspectId;
  readonly name: string;
  /** Papel na mitologia, visível ao jogador. Ex.: "Guardião da Bifröst". */
  readonly role: string;
  /** Como fala e se comporta. Vira parte do system prompt na Fase 3. */
  readonly personality: string;
  /**
   * A versão que conta em público: o que afirma e como se defende quando pressionado.
   * Dá ao LLM algo concreto para dizer NO LUGAR do segredo (sem isso, o modelo
   * fica rondando a verdade e acaba insinuando). Pode ser mentira, de propósito.
   */
  readonly coverStory: string;
  /** O que esconde. NUNCA deve ser enviado ao jogador. */
  readonly secret: string;
}
