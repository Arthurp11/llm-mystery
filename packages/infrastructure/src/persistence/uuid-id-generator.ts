import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '@mystery/application';

/** ADAPTER: ids aleatórios (UUID v4). Infraestrutura pode usar APIs do Node; domínio não. */
export class UuidIdGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
