import type { RandomSource } from '@mystery/application';

/** ADAPTER: o sorteio de verdade. Basta para um jogo (não é para criptografia). */
export class MathRandomSource implements RandomSource {
  next(): number {
    return Math.random();
  }
}
