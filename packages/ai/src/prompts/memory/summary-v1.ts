import { z } from 'zod';
import type { Interrogation, Suspect } from '@mystery/domain';
import type { LlmMessage } from '../../llm-client.js';

/**
 * summary-v1: resume as trocas ANTIGAS de uma conversa (memória de longo prazo).
 *
 * Em terceira pessoa e SEM copiar frases: o objetivo é o suspeito lembrar o
 * que já disse sem ter as próprias falas literais na frente (que um modelo
 * pequeno tende a imitar: a origem dos bordões, LIMITACOES item 4).
 * Guarda POSIÇÕES (o que afirmou, negou, revelou), que é o que mantém o
 * personagem coerente.
 */
export const SUMMARY_PROMPT_VERSION = 'summary-v1';

export const summarySchema = z.object({ resumo: z.string().min(1).max(700) });

export function buildSummaryMessages(
  suspect: Pick<Suspect, 'name'>,
  exchanges: readonly Pick<Interrogation, 'question' | 'answer'>[],
): LlmMessage[] {
  const system = [
    'Você resume conversas de um jogo de mistério.',
    `Resuma o que a völva (a investigadora) perguntou a ${suspect.name} e o que ${suspect.name}`,
    'AFIRMOU, NEGOU ou REVELOU, em 2 a 4 frases curtas, em terceira pessoa.',
    'Guarde os fatos e as posições (ex.: "disse que passou a manhã no salão").',
    'Não copie frases literalmente. Não invente nada que não esteja na conversa.',
    'Responda em JSON com o campo "resumo".',
  ].join('\n');
  const transcript = exchanges
    .map((t) => `Völva: ${t.question}\n${suspect.name}: ${t.answer}`)
    .join('\n\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: transcript },
  ];
}
