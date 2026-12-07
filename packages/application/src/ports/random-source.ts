/**
 * PORT de aleatoriedade. Mesmo truque do IdGenerator: a API usa o sorteio
 * de verdade, e os testes usam números fixos para saber qual caso vai sair.
 */
export interface RandomSource {
  /** Um número em [0, 1), como o Math.random(). */
  next(): number;
}
