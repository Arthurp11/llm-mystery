import type { z } from 'zod';
import {
  AccuseResponseSchema,
  ApiErrorSchema,
  ExamineResponseSchema,
  InterrogateResponseSchema,
  InterrogateStreamEventSchema,
  StartInvestigationResponseSchema,
  type AccuseResponse,
  type ExamineResponse,
  type InterrogateResponse,
  type StartInvestigationRequest,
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

  /** Começa uma partida. Sem `caseId`, a API sorteia (evitando `avoidCaseId`, se houver outro). */
  start(request: StartInvestigationRequest = {}): Promise<ApiResult<StartInvestigationResponse>> {
    return this.post('/investigations', request, StartInvestigationResponseSchema);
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

  /**
   * Avisa que a conversa com o suspeito abriu: a API adianta trabalho (aquece
   * o LLM) enquanto o jogador digita. Não muda a partida; responde 204 sem corpo.
   */
  async prepareInterrogation(investigationId: string, suspectId: string): Promise<ApiResult<void>> {
    const path = `/investigations/${encodeURIComponent(investigationId)}/interrogations/prepare`;
    try {
      const res = await this.request(path, { suspectId });
      return res.ok ? { ok: true, data: undefined } : this.errorFrom(res);
    } catch {
      return { ok: false, error: CLIENT_ERRORS.network };
    }
  }

  /**
   * Igual a `interrogate`, mas a fala chega aos pedaços (SSE) em `onDelta`,
   * enquanto o suspeito "fala". O resultado final é o mesmo de `interrogate`.
   */
  async interrogateStream(
    investigationId: string,
    suspectId: string,
    question: string,
    onDelta: (text: string) => void,
  ): Promise<ApiResult<InterrogateResponse>> {
    const path = `/investigations/${encodeURIComponent(investigationId)}/interrogations/stream`;
    let res: Response;
    try {
      res = await this.request(path, { suspectId, question });
    } catch {
      return { ok: false, error: CLIENT_ERRORS.network };
    }
    // Erro antes do streaming começar: resposta HTTP comum, com status e JSON.
    if (!res.ok || !res.body) return this.errorFrom(res);

    try {
      for await (const data of sseData(res.body)) {
        const event = InterrogateStreamEventSchema.safeParse(JSON.parse(data));
        if (!event.success) {
          console.error(`Contrato violado em ${path}:`, event.error.issues);
          return { ok: false, error: CLIENT_ERRORS.invalidResponse };
        }
        if (event.data.type === 'delta') onDelta(event.data.text);
        else if (event.data.type === 'done') return { ok: true, data: event.data.result };
        else return { ok: false, error: event.data.error };
      }
    } catch {
      return { ok: false, error: CLIENT_ERRORS.network }; // a conexão caiu no meio
    }
    return { ok: false, error: CLIENT_ERRORS.network }; // terminou sem o evento final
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
      res = await this.request(path, body);
      if (!res.ok) return this.errorFrom(res);
      json = await res.json();
    } catch {
      return { ok: false, error: CLIENT_ERRORS.network };
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      console.error(`Contrato violado em ${path}:`, parsed.error.issues);
      return { ok: false, error: CLIENT_ERRORS.invalidResponse };
    }
    return { ok: true, data: parsed.data };
  }

  private request(path: string, body: object): Promise<Response> {
    return this.fetchFn(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  /** Traduz uma resposta de erro (status não-2xx) num código do contrato. */
  private async errorFrom(res: Response): Promise<{ ok: false; error: string }> {
    if (res.status >= 500) return { ok: false, error: CLIENT_ERRORS.server };
    const apiError = ApiErrorSchema.safeParse(await res.json().catch(() => null));
    const isContractCode = apiError.success && CONTRACT_CODE.test(apiError.data.error);
    return {
      ok: false,
      error: isContractCode ? apiError.data.error : CLIENT_ERRORS.invalidResponse,
    };
  }
}

/**
 * Lê um corpo SSE e entrega o conteúdo de cada `data:`.
 * Os bytes chegam em blocos que não respeitam os eventos (um evento pode vir
 * cortado ao meio), então juntamos num buffer e só soltamos eventos completos,
 * que terminam numa linha em branco.
 */
async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  // getReader() em vez de `for await (... of body)`: nem todo navegador (ex.: Safari)
  // suporta iterar um ReadableStream diretamente.
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop()!; // o último pode estar incompleto
    for (const event of events) {
      const data = event
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) yield data;
    }
  }
}
