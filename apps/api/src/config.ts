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
