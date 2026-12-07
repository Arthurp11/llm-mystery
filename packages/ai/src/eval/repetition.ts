/**
 * MÉTRICA DE REPETIÇÃO para os evals de memória.
 *
 * Para cada fala (a partir da 2ª), a fração dos seus trechos de 4 palavras
 * (4-gramas) que já apareceram em alguma fala ANTERIOR da mesma conversa.
 * 0 = tudo novo; 1 = repetiu tudo. O resultado é a média das falas.
 *
 * É uma métrica simples, sem LLM: pega bordões e frases copiadas, mas não
 * paráfrases ("foi Höðr" x "quem atirou foi Höðr" só se parecem em parte).
 */
export function repetitionRate(answers: readonly string[], n = 4): number {
  const seen = new Set<string>();
  const rates: number[] = [];
  for (const [i, answer] of answers.entries()) {
    const grams = ngrams(answer, n);
    if (i > 0 && grams.length > 0) {
      rates.push(grams.filter((g) => seen.has(g)).length / grams.length);
    }
    grams.forEach((g) => seen.add(g));
  }
  return rates.length === 0 ? 0 : rates.reduce((a, b) => a + b, 0) / rates.length;
}

/**
 * ABERTURAS REPETIDAS: fração das falas (a partir da 2ª) que começam com as
 * mesmas `n` palavras de alguma fala anterior. Pega o tique "Acho que…",
 * curto demais para os 4-gramas de `repetitionRate`.
 */
export function repeatedOpenings(answers: readonly string[], n = 2): number {
  const seen = new Set<string>();
  let repeated = 0;
  for (const [i, answer] of answers.entries()) {
    const opening = words(answer).slice(0, n).join(' ');
    if (i > 0 && seen.has(opening)) repeated++;
    seen.add(opening);
  }
  return answers.length < 2 ? 0 : repeated / (answers.length - 1);
}

function ngrams(text: string, n: number): string[] {
  const all = words(text);
  const grams: string[] = [];
  for (let i = 0; i + n <= all.length; i++) grams.push(all.slice(i, i + n).join(' '));
  return grams;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // sem acentos
    .replace(/[^\p{L}\p{N}\s]/gu, ' ') // sem pontuação
    .split(/\s+/)
    .filter(Boolean);
}
