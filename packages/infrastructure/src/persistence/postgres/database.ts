import postgres from 'postgres';

/** A conexão com o Postgres (na verdade um POOL: abre conexões sob demanda e as reaproveita). */
export type Database = postgres.Sql;

export interface DatabaseOptions {
  /** Ex.: postgres://mystery:mystery@localhost:5433/mystery */
  readonly url: string;
  /** Em qual schema procurar as tabelas. Os testes usam um schema descartável. */
  readonly schema?: string;
}

export function createDatabase({ url, schema }: DatabaseOptions): Database {
  return postgres(url, {
    max: 5,
    // Postgres desligado: desiste em 3 s (o padrão, 30 s, travaria o suspeito).
    connect_timeout: 3,
    // O tipo `vector` mora no schema public; o schema próprio vem antes na busca.
    connection: schema ? { search_path: `${schema}, public` } : {},
    // Avisos como "a tabela já existe, pulando" só poluiriam o log.
    onnotice: false,
  });
}

/**
 * O pgvector recebe e devolve vetores como TEXTO: '[0.1,0.2,...]'.
 * (Há bibliotecas para isso, mas são duas linhas.)
 */
export const toVectorLiteral = (vector: readonly number[]): string => `[${vector.join(',')}]`;
export const fromVectorLiteral = (text: string): number[] => JSON.parse(text) as number[];
