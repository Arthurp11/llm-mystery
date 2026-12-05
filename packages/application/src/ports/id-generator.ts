/**
 * PORT para gerar ids. Parece exagero, mas permite que os testes
 * usem ids previsíveis ("inv-1") em vez de UUIDs aleatórios.
 */
export interface IdGenerator {
  next(): string;
}
