import { z } from 'zod';

/** Mesmo formato dos ids do domínio (kebab-case). Validar aqui evita exceção lá dentro. */
const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id inválido');

/* ---------- Views (o que o jogador pode ver) ---------- */

export const SuspectViewSchema = z.object({ id: z.string(), name: z.string(), role: z.string() });
export const ClueViewSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
});
export const ExaminableSchema = z.object({ id: z.string(), location: z.string() });

export type SuspectView = z.infer<typeof SuspectViewSchema>;
export type ClueView = z.infer<typeof ClueViewSchema>;
export type Examinable = z.infer<typeof ExaminableSchema>;

/* ---------- POST /api/investigations ---------- */

export const StartInvestigationRequestSchema = z.object({ caseId: Slug });
export const StartInvestigationResponseSchema = z.object({
  investigationId: z.string(),
  themeId: z.string(),
  caseTitle: z.string(),
  victim: z.string(),
  summary: z.string(),
  suspects: z.array(SuspectViewSchema).readonly(),
  examinables: z.array(ExaminableSchema).readonly(),
  maxQuestions: z.number().int().positive(),
  /** Regra do domínio exposta pela API: o front exibe, nunca decide. */
  minCluesToAccuse: z.number().int().nonnegative(),
});

export type StartInvestigationRequest = z.infer<typeof StartInvestigationRequestSchema>;
export type StartInvestigationResponse = z.infer<typeof StartInvestigationResponseSchema>;

/* ---------- POST /api/investigations/:id/interrogations ---------- */

export const InterrogateRequestSchema = z.object({
  suspectId: Slug,
  // O limite de tamanho é regra do domínio; aqui só um teto de segurança contra payloads enormes.
  question: z.string().max(2000),
});
export const InterrogateResponseSchema = z.object({
  answer: z.string(),
  newClue: ClueViewSchema.nullable(),
  remainingQuestions: z.number().int().nonnegative(),
});

export type InterrogateRequest = z.infer<typeof InterrogateRequestSchema>;
export type InterrogateResponse = z.infer<typeof InterrogateResponseSchema>;

/* ---------- POST /api/investigations/:id/examinations ---------- */

export const ExamineRequestSchema = z.object({ clueId: Slug });
export const ExamineResponseSchema = z.object({ clue: ClueViewSchema, isNew: z.boolean() });

export type ExamineRequest = z.infer<typeof ExamineRequestSchema>;
export type ExamineResponse = z.infer<typeof ExamineResponseSchema>;

/* ---------- POST /api/investigations/:id/accusation ---------- */

export const AccuseRequestSchema = z.object({
  suspectId: Slug,
  reasoning: z.string().max(4000),
});
export const AccuseResponseSchema = z.object({
  correct: z.boolean(),
  status: z.enum(['in_progress', 'solved', 'failed']),
  culprit: SuspectViewSchema,
});

export type AccuseRequest = z.infer<typeof AccuseRequestSchema>;
export type AccuseResponse = z.infer<typeof AccuseResponseSchema>;

/* ---------- Erros ---------- */

/**
 * Corpo de toda resposta de erro. `error` é um código estável (ex.: "NOT_ENOUGH_CLUES");
 * a mensagem amigável é responsabilidade de quem exibe (o jogo), não da API.
 */
export const ApiErrorSchema = z.object({ error: z.string() });
export type ApiError = z.infer<typeof ApiErrorSchema>;
