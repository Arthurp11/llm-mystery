import { z } from 'zod';

/**
 * Emoções que o suspeito pode demonstrar. Uma lista fechada mantém a interface previsível.
 * São SUBSTANTIVOS ("ironia", não "irônico"): servem para Loki e Freya sem
 * erro de concordância, e o domínio não precisa saber o gênero de ninguém.
 */
export const EMOTIONS = [
  'calma',
  'nervosismo',
  'raiva',
  'tristeza',
  'ironia',
  'orgulho',
  'medo',
  'vergonha',
  'desconfiança',
] as const;

/**
 * STRUCTURED OUTPUT: o formato exato que o LLM deve devolver.
 *
 * O schema é montado POR PERGUNTA: `pistaRevelada` só aceita os ids das pistas
 * que ESTE suspeito conhece. O modelo literalmente não consegue "inventar" outra.
 * Os nomes dos campos estão em português porque o modelo lê o schema: nomes
 * claros na língua da conversa ajudam ele a preencher certo.
 */
export function suspectReplySchema(knownClueIds: readonly string[]) {
  const [first, ...rest] = knownClueIds;
  // A ORDEM IMPORTA: o modelo gera os campos nesta ordem. Decidir a pista
  // antes de falar deixa a fala coerente com ela (ver suspect-v2).
  return z.object({
    pistaRevelada: first ? z.enum([first, ...rest]).nullable() : z.null(),
    emocao: z.enum(EMOTIONS),
    fala: z.string().min(1).max(800),
  });
}

export type SuspectReply = z.infer<ReturnType<typeof suspectReplySchema>>;
