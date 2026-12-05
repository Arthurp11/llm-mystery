/**
 * @mystery/contracts
 *
 * Schemas zod compartilhados entre o jogo (front) e a API (back).
 * Um único schema gera o tipo TypeScript E valida os dados em runtime.
 */
import { z } from 'zod';

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  game: z.string(),
  version: z.string(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
