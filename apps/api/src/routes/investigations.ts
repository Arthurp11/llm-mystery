import type { FastifyInstance, FastifyReply } from 'fastify';
import type { z } from 'zod';
import type { ApplicationError } from '@mystery/application';
import {
  AccuseRequestSchema,
  ExamineRequestSchema,
  InterrogateRequestSchema,
  PrepareInterrogationRequestSchema,
  StartInvestigationRequestSchema,
  type AccuseResponse,
  type ExamineResponse,
  type InterrogateResponse,
  type InterrogateStreamEvent,
  type StartInvestigationResponse,
} from '@mystery/contracts';
import { CaseId, ClueId, InvestigationId, SuspectId, type Result } from '@mystery/domain';
import type { Container } from '../container.js';
import { statusFor } from '../http/error-status.js';
import { SseWriter } from '../http/sse.js';

type IdParams = { Params: { id: string } };

/**
 * Rotas FINAS: só traduzem HTTP ⇄ caso de uso.
 *   1. valida o corpo com o contrato (zod)
 *   2. converte para os tipos do domínio (ids)
 *   3. chama o caso de uso
 *   4. converte o Result em resposta HTTP
 * Nenhuma regra de negócio mora aqui.
 */
export async function investigationRoutes(api: FastifyInstance, container: Container) {
  api.post('/investigations', async (request, reply) => {
    const body = parseBody(StartInvestigationRequestSchema, request.body, reply);
    if (!body) return reply;

    // Sem caseId, o caso de uso sorteia (evitando o último jogado, se o jogo informar).
    const result = await container.startInvestigation.execute({
      caseId: body.caseId === undefined ? undefined : CaseId(body.caseId),
      avoidCaseId: body.avoidCaseId === undefined ? undefined : CaseId(body.avoidCaseId),
    });
    return send<StartInvestigationResponse>(reply, result, 201);
  });

  api.post<IdParams>('/investigations/:id/interrogations', async (request, reply) => {
    const investigationId = parseInvestigationId(request.params.id, reply);
    if (!investigationId) return reply;
    const body = parseBody(InterrogateRequestSchema, request.body, reply);
    if (!body) return reply;

    const result = await container.interrogateSuspect.execute({
      investigationId,
      suspectId: SuspectId(body.suspectId),
      question: body.question,
    });
    return send<InterrogateResponse>(reply, result);
  });

  /**
   * O jogador abriu a conversa: o diálogo adianta o que não depende da pergunta
   * (aquece o cache do LLM) enquanto ele digita. 204: não há o que devolver.
   */
  api.post<IdParams>('/investigations/:id/interrogations/prepare', async (request, reply) => {
    const investigationId = parseInvestigationId(request.params.id, reply);
    if (!investigationId) return reply;
    const body = parseBody(PrepareInterrogationRequestSchema, request.body, reply);
    if (!body) return reply;

    const result = await container.prepareInterrogation.execute({
      investigationId,
      suspectId: SuspectId(body.suspectId),
    });
    if (result.ok) return reply.code(204).send();
    return reply.code(statusFor(result.error)).send({ error: result.error });
  });

  /**
   * A mesma pergunta, mas com a fala chegando aos pedaços (SSE), enquanto o LLM gera.
   * Erros antes da 1ª palavra saem como resposta HTTP normal (status + JSON);
   * depois que o streaming começou, só podem sair como evento `error`.
   */
  api.post<IdParams>('/investigations/:id/interrogations/stream', async (request, reply) => {
    const investigationId = parseInvestigationId(request.params.id, reply);
    if (!investigationId) return reply;
    const body = parseBody(InterrogateRequestSchema, request.body, reply);
    if (!body) return reply;

    const sse = new SseWriter(reply);
    const emit = (event: InterrogateStreamEvent) => sse.send(event);
    // A conexão fechou antes de terminarmos = o jogador desistiu (rede caiu, aba fechada).
    // Avisa o caso de uso para parar o LLM e não gastar a pergunta.
    const abort = new AbortController();
    reply.raw.on('close', () => {
      if (!reply.raw.writableFinished) abort.abort();
    });
    try {
      const result = await container.interrogateSuspect.execute({
        investigationId,
        suspectId: SuspectId(body.suspectId),
        question: body.question,
        onAnswerDelta: (text) => emit({ type: 'delta', text }),
        signal: abort.signal,
      });
      if (!result.ok && !sse.started) return send(reply, result);
      emit(
        result.ok
          ? { type: 'done', result: result.value satisfies InterrogateResponse }
          : { type: 'error', error: result.error },
      );
    } catch (error) {
      if (abort.signal.aborted) return reply; // não há mais ninguém ouvindo
      if (!sse.started) throw error; // o Fastify responde 500, como nas outras rotas
      request.log.error(error);
      emit({ type: 'error', error: 'SERVER_ERROR' });
    }
    sse.end();
    return reply;
  });

  api.post<IdParams>('/investigations/:id/examinations', async (request, reply) => {
    const investigationId = parseInvestigationId(request.params.id, reply);
    if (!investigationId) return reply;
    const body = parseBody(ExamineRequestSchema, request.body, reply);
    if (!body) return reply;

    const result = await container.examineClue.execute({
      investigationId,
      clueId: ClueId(body.clueId),
    });
    return send<ExamineResponse>(reply, result);
  });

  api.post<IdParams>('/investigations/:id/accusation', async (request, reply) => {
    const investigationId = parseInvestigationId(request.params.id, reply);
    if (!investigationId) return reply;
    const body = parseBody(AccuseRequestSchema, request.body, reply);
    if (!body) return reply;

    const result = await container.makeAccusation.execute({
      investigationId,
      suspectId: SuspectId(body.suspectId),
      reasoning: body.reasoning,
    });
    return send<AccuseResponse>(reply, result);
  });
}

/**
 * Converte o id da URL no tipo do domínio. Um id malformado (ex.: só espaços)
 * faria o construtor lançar exceção e virar 500; como nenhuma investigação
 * pode ter esse id, a resposta honesta é 404.
 */
function parseInvestigationId(raw: string, reply: FastifyReply): InvestigationId | null {
  try {
    return InvestigationId(raw);
  } catch {
    reply.code(404).send({ error: 'INVESTIGATION_NOT_FOUND' });
    return null;
  }
}

/** Valida o corpo. Se for inválido, já responde 400 e devolve null. */
function parseBody<S extends z.ZodType>(schema: S, body: unknown, reply: FastifyReply) {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data as z.infer<S>;
  reply.code(400).send({ error: 'INVALID_REQUEST' });
  return null;
}

/**
 * Converte o Result do caso de uso em resposta HTTP.
 * O tipo genérico garante em compilação que o valor tem o formato do contrato.
 */
function send<T>(reply: FastifyReply, result: Result<T, ApplicationError>, successStatus = 200) {
  if (result.ok) return reply.code(successStatus).send(result.value);
  return reply.code(statusFor(result.error)).send({ error: result.error });
}
