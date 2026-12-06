/** Sequências de escape do JSON que viram outro caractere (as demais, como \\" e \\\\, viram o próprio caractere). */
const ESCAPES: Readonly<Record<string, string>> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' };

/**
 * Lê o valor de um campo texto de um JSON AINDA INCOMPLETO.
 *
 *   partialStringField('{"fala":"Eu esta', 'fala')        → 'Eu esta'
 *   partialStringField('{"fala":"Eu estava","emo', 'fala') → 'Eu estava'
 *   partialStringField('{"fa', 'fala')                     → ''
 *
 * Por que não `JSON.parse`? Porque ele só aceita JSON completo, e no streaming
 * o modelo ainda está no meio da frase. Funciona porque a gramática do Ollama
 * gera os campos na ordem do schema: `fala` vem primeiro.
 */
export function partialStringField(json: string, key: string): string {
  const start = new RegExp(`"${key}"\\s*:\\s*"`).exec(json);
  if (!start) return '';

  let value = '';
  for (let i = start.index + start[0].length; i < json.length; i++) {
    const ch = json[i]!;
    if (ch === '"') break; // fim do texto
    if (ch !== '\\') {
      value += ch;
      continue;
    }
    // Escape: se ele ainda não chegou inteiro, para aqui e espera o próximo pedaço.
    const next = json[i + 1];
    if (next === undefined) break;
    if (next === 'u') {
      const hex = json.slice(i + 2, i + 6);
      if (hex.length < 4) break;
      value += String.fromCharCode(Number.parseInt(hex, 16));
      i += 5;
    } else {
      value += ESCAPES[next] ?? next;
      i += 1;
    }
  }
  return value;
}
