import { z } from 'zod';

/** Trata `API_PORT=` (vazio) como "não definido", para cair no valor padrão. */
const emptyAsUndefined = (value: unknown) => (value === '' ? undefined : value);

/**
 * Configuração da API validada com zod.
 * Princípio "fail fast": se o .env estiver errado, a API não sobe,
 * em vez de rodar com um valor estranho (ex.: porta 0 ou NaN).
 */
const ConfigSchema = z.object({
  API_PORT: z.preprocess(emptyAsUndefined, z.coerce.number().int().min(1).max(65535).default(3333)),
  // 127.0.0.1 = só esta máquina. Use 0.0.0.0 apenas dentro de container.
  API_HOST: z.preprocess(emptyAsUndefined, z.string().default('127.0.0.1')),

  // Diálogo dos suspeitos: "llm" (Ollama, com o roteiro como plano B) ou "scripted" (só o roteiro).
  DIALOGUE: z.preprocess(emptyAsUndefined, z.enum(['llm', 'scripted']).default('llm')),
  OLLAMA_BASE_URL: z.preprocess(emptyAsUndefined, z.url().default('http://localhost:11434')),
  OLLAMA_MODEL: z.preprocess(emptyAsUndefined, z.string().min(1).default('qwen3:8b')),
  LLM_TIMEOUT_MS: z.preprocess(
    emptyAsUndefined,
    z.coerce.number().int().positive().default(60_000),
  ),

  // RAG (Fase 4): os suspeitos consultam a base de conhecimento antes de falar.
  RAG: z.preprocess(emptyAsUndefined, z.enum(['on', 'off']).default('on')),
  // MEMÓRIA por resumo (Fase 5): desligada por padrão. O eval (pnpm eval:memory) não
  // mostrou ganho além do ruído em conversas curtas, e cada resposta custa uma
  // chamada extra ao modelo. Ver docs/LIMITACOES.md.
  MEMORY: z.preprocess(emptyAsUndefined, z.enum(['on', 'off']).default('off')),
  // JUIZ (Fase 7): um LLM dá nota ao raciocínio da acusação. Só vale com DIALOGUE=llm.
  JUDGE: z.preprocess(emptyAsUndefined, z.enum(['on', 'off']).default('on')),
  // OBSERVABILIDADE (Fase 8): cada chamada ao LLM vira uma linha em TRACES_FILE (pnpm traces).
  TRACES: z.preprocess(emptyAsUndefined, z.enum(['on', 'off']).default('on')),
  // GUARDRAILS (Fase 8): checagens de entrada e saída do diálogo. "off" só para comparar.
  GUARDRAILS: z.preprocess(emptyAsUndefined, z.enum(['on', 'off']).default('on')),
  // Modelo de EMBEDDINGS (Fase 4). Trocar de modelo exige reingerir (pnpm ingest).
  EMBEDDING_MODEL: z.preprocess(
    emptyAsUndefined,
    z.string().min(1).default('qwen3-embedding:0.6b'),
  ),

  // Postgres + pgvector (Fase 4). O padrão é o do docker-compose.yml.
  DATABASE_URL: z.preprocess(
    emptyAsUndefined,
    z.url().default('postgres://mystery:mystery@localhost:5433/mystery'),
  ),
});

export type Config = z.infer<typeof ConfigSchema>;

/** Recebe o env como parâmetro (em vez de ler process.env direto) para ser testável. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = ConfigSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Configuração inválida:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
