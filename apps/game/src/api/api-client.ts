import type { z } from 'zod';
import {
  AccuseResponseSchema,
  ApiErrorSchema,
  ExamineResponseSchema,
  InterrogateResponseSchema,
  StartInvestigationResponseSchema,
  type AccuseResponse,
  type ExamineResponse,
  type InterrogateResponse,
  type StartInvestigationResponse,
} from '@mystery/contracts';

/** Resultado de uma chamada: o mesmo padrão Result do domínio, agora no front. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Erros que nascem no próprio cliente (não vêm da API). */
export const CLIENT_ERRORS = {
  network: 'NETWORK_ERROR',
  invalidResponse: 'INVALID_RESPONSE',
  server: 'SERVER_ERROR',
} as const;

/**
 * Códigos do contrato são MAIUSCULAS_COM_UNDERLINE (ex.: NOT_ENOUGH_CLUES).
 * Respostas de erro do próprio Fastify ({ error: 'Bad Request' }) também têm
 * um campo `error`, mas não seguem esse formato: não as tratamos como código.
 */
const CONTRACT_CODE = /^[A-Z][A-Z0-9_]*$/;

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Único ponto do jogo que fala HTTP.
 *
 * As cenas não chamam `fetch` direto: usam este cliente, que valida TODA
 * resposta com o contrato compartilhado. Se a API mudar de URL ou ganhar
 * autenticação, só este arquivo muda. (O "fetch" é injetável para testar.)
 */
export class ApiClient {
  constructor(
    private readonly baseUrl = '/api',
    private readonly fetchFn: FetchFn = (input, init) => fetch(input, init),
  ) {}

  start(caseId: string): Promise<ApiResult<StartInvestigationResponse>> {
    return this.post('/investigations', { caseId }, StartInvestigationResponseSchema);
  }

  interrogate(
    investigationId: string,
    suspectId: string,
    question: string,
  ): Promise<ApiResult<InterrogateResponse>> {
    return this.post(
      `/investigations/${encodeURIComponent(investigationId)}/interrogations`,
      { suspectId, question },
      InterrogateResponseSchema,
    );
  }

  examine(investigationId: string, clueId: string): Promise<ApiResult<ExamineResponse>> {
    return this.post(
      `/investigations/${encodeURIComponent(investigationId)}/examinations`,
      { clueId },
      ExamineResponseSchema,
    );
  }

  accuse(
    investigationId: string,
    suspectId: string,
    reasoning: string,
  ): Promise<ApiResult<AccuseResponse>> {
    return this.post(
      `/investigations/${encodeURIComponent(investigationId)}/accusation`,
      { suspectId, reasoning },
      AccuseResponseSchema,
    );
  }

  private async post<S extends z.ZodType>(
    path: string,
    body: object,
    schema: S,
  ): Promise<ApiResult<z.infer<S>>> {
    let res: Response;
    let json: unknown;
    try {
      res = await this.fetchFn(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      json = await res.json();
    } catch {
      return { ok: false, error: CLIENT_ERRORS.network };
    }

    if (!res.ok) {
      if (res.status >= 500) return { ok: false, error: CLIENT_ERRORS.server };
      const apiError = ApiErrorSchema.safeParse(json);
      const isContractCode = apiError.success && CONTRACT_CODE.test(apiError.data.error);
      return {
        ok: false,
        error: isContractCode ? apiError.data.error : CLIENT_ERRORS.invalidResponse,
      };
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      console.error(`Contrato violado em ${path}:`, parsed.error.issues);
      return { ok: false, error: CLIENT_ERRORS.invalidResponse };
    }
    return { ok: true, data: parsed.data };
  }
}
