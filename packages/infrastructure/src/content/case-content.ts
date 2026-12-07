import type { MysteryCase } from '@mystery/domain';
import type { CaseScript } from '../dialogue/scripted-suspect-dialogue.js';

/**
 * Tudo que um caso traz, num pacote só. Adicionar um caso ao jogo =
 * criar a pasta dele (ex.: `norse/death-of-baldr/`) exportando um
 * `CaseContent` e registrá-lo em `content/index.ts`. As fichas de lore
 * ficam na pasta de lore do tema, marcadas com `case: <id do caso>`.
 * O passo a passo completo está em docs/COMO-ADICIONAR-UM-CASO.md.
 */
export interface CaseContent {
  /** Suspeitos, pistas e culpado (validado pelo domínio ao ser criado). */
  readonly mysteryCase: MysteryCase;
  /** Roteiro sem IA: o plano B quando o LLM falha (e o diálogo dos testes). */
  readonly script: CaseScript;
  /**
   * Fatos do crime que a lore NUNCA pode contar. Se contasse, a busca do RAG
   * entregaria a pista ao suspeito sem o jogador perguntar a coisa certa.
   * Vale para a lore de TODOS os casos: eles se passam no mesmo mundo, e a
   * lore de um não pode entregar a solução de outro (ver lore.test.ts).
   */
  readonly spoilers: readonly RegExp[];
  /**
   * Dataset rotulado do classificador de pistas (`pnpm eval:reveal`): perguntas
   * a cada suspeito e a pista que DEVERIA sair (ou null). O cases.test.ts
   * confere que ele é coerente com o caso, sem precisar de LLM.
   */
  readonly revealCases: readonly RevealCase[];
}

/**
 * Uma linha do dataset de revelação. Perguntas genéricas, provocações e
 * assuntos VIZINHOS ao segredo esperam null de propósito: são as que pegam
 * o modelo (revelar sem o jogador perguntar a coisa certa estraga o mistério).
 */
export interface RevealCase {
  readonly suspectId: string;
  readonly question: string;
  readonly expected: string | null;
}
