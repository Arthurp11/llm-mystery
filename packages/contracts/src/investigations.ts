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

export const StartInvestigationRequestSchema = z.object({
  /** Caso pedido. Sem ele, a API sorteia um. */
  caseId: Slug.optional(),
  /** No sorteio, evita este caso (o último jogado), se houver outro. */
  avoidCaseId: Slug.optional(),
});
export const StartInvestigationResponseSchema = z.object({
  investigationId: z.string(),
  /** Qual caso saiu: o jogo usa para escolher o mapa. */
  caseId: z.string(),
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
  /** Reação do suspeito (ex.: "nervoso"); null quando o diálogo não informa. */
  emotion: z.string().nullable(),
  newClue: ClueViewSchema.nullable(),
  remainingQuestions: z.number().int().nonnegative(),
});

export type InterrogateRequest = z.infer<typeof InterrogateRequestSchema>;
export type InterrogateResponse = z.infer<typeof InterrogateResponseSchema>;

/* ---------- POST /api/investigations/:id/interrogations/prepare ---------- */

/**
 * O jogador abriu a conversa com um suspeito: a API pode adiantar trabalho
 * enquanto ele digita. Responde 204 (sem corpo). Não muda a partida.
 */
export const PrepareInterrogationRequestSchema = z.object({ suspectId: Slug });
export type PrepareInterrogationRequest = z.infer<typeof PrepareInterrogationRequestSchema>;

/* ---------- POST /api/investigations/:id/interrogations/stream (SSE) ---------- */

/**
 * Mesmo pedido da rota acima, mas a resposta chega como SERVER-SENT EVENTS:
 * várias linhas `data: <json>`, uma por evento, separadas por uma linha em branco.
 *
 *   data: {"type":"delta","text":"Eu "}
 *   data: {"type":"delta","text":"estava..."}
 *   data: {"type":"done","result":{...InterrogateResponse}}
 *
 * Os `delta` são PRÉVIA. O `done` traz a resposta final, que é a que vale
 * (se o LLM falhou no meio e o roteiro assumiu, o texto final é outro).
 */
export const InterrogateStreamEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('delta'), text: z.string() }),
  z.object({ type: z.literal('done'), result: InterrogateResponseSchema }),
  z.object({ type: z.literal('error'), error: z.string() }),
]);

export type InterrogateStreamEvent = z.infer<typeof InterrogateStreamEventSchema>;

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
const RubricScoreSchema = z.object({ score: z.number().int().min(0).max(2), why: z.string() });

/** A nota do juiz (LLM-as-a-judge) para o raciocínio: 3 critérios de 0 a 2. */
export const AccusationEvaluationSchema = z.object({
  evidence: RubricScoreSchema,
  motiveAndMeans: RubricScoreSchema,
  logic: RubricScoreSchema,
  total: z.number().int().min(0).max(6),
  feedback: z.string(),
});

export const AccuseResponseSchema = z.object({
  correct: z.boolean(),
  status: z.enum(['in_progress', 'solved', 'failed']),
  culprit: SuspectViewSchema,
  /** null quando o juiz está desligado ou falhou: a acusação vale do mesmo jeito. */
  evaluation: AccusationEvaluationSchema.nullable(),
});

export type AccuseRequest = z.infer<typeof AccuseRequestSchema>;
export type AccuseResponse = z.infer<typeof AccuseResponseSchema>;
export type AccusationEvaluation = z.infer<typeof AccusationEvaluationSchema>;

/* ---------- Erros ---------- */

/**
 * Corpo de toda resposta de erro. `error` é um código estável (ex.: "NOT_ENOUGH_CLUES");
 * a mensagem amigável é responsabilidade de quem exibe (o jogo), não da API.
 */
export const ApiErrorSchema = z.object({ error: z.string() });
export type ApiError = z.infer<typeof ApiErrorSchema>;
