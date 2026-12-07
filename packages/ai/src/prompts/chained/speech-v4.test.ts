import { describe, expect, it } from 'vitest';
import type { KnowledgeSnippet, SuspectDialogueInput } from '@mystery/application';
import { buildCase, ids } from '@mystery/domain/testing';
import { speechPromptV3 } from './speech-v3.js';
import { speechPromptV4 } from './speech-v4.js';

const mysteryCase = buildCase();
const loki = mysteryCase.findSuspect(ids.loki)!;

const input = (question: string, turns: number): SuspectDialogueInput => ({
  caseId: mysteryCase.id,
  briefing: { title: 'A morte de Baldr', victim: 'Baldr', summary: 'Baldr caiu morto.' },
  suspect: loki,
  question,
  history: Array.from({ length: turns }, (_, i) => ({
    suspectId: loki.id,
    question: `P${i + 1}?`,
    answer: `R${i + 1}.`,
  })),
  knownClues: mysteryCase.testimonyCluesOf(loki.id),
});
const snippet = (id: string): KnowledgeSnippet => ({
  id,
  title: `Doc — ${id}`,
  content: `conteúdo sobre ${id}`,
  source: 's',
  score: 1,
});
const system = (messages: { content: string }[]) => messages[0]!.content;

/** Tamanho do começo em comum: é o que o cache de prefixo do Ollama reaproveita. */
const sharedPrefix = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(0, i);
};

describe('speech-v4 (ordenada para o cache de prefixo)', () => {
  // Duas perguntas seguidas ao mesmo suspeito: a 2ª tem uma troca a mais e outras lembranças.
  const first = (p = speechPromptV4) =>
    system(p.buildMessages(input('Onde você estava?', 1), null, 6, [snippet('salao')]));
  const second = (p = speechPromptV4) =>
    system(p.buildMessages(input('E os seus filhos?', 2), null, 6, [snippet('filhos')]));

  it('two different questions share the whole fixed part, rules included, plus the old turns', () => {
    const shared = sharedPrefix(first(), second());
    expect(shared).toContain('COMO RESPONDER:');
    expect(shared).toContain('Responda em JSON');
    expect(shared).toContain('Völva: P1?\nVocê: R1.'); // o histórico antigo também
  });

  it('(why v4 exists) in v3 the rules come after what changes, so they are re-read every time', () => {
    const shared = sharedPrefix(first(speechPromptV3), second(speechPromptV3));
    expect(shared).not.toContain('COMO RESPONDER:');
  });

  it('keeps the task last, closest to the answer', () => {
    const lines = second().trimEnd().split('\n');
    expect(lines.at(-3)).toMatch(/^SUA TAREFA NESTA RESPOSTA/);
  });

  it('has exactly the same content as v3, only reordered', () => {
    const lines = (p = speechPromptV4) =>
      system(
        p.buildMessages(
          input('Foi você?', 3),
          mysteryCase.testimonyCluesOf(loki.id)[0]!,
          6,
          [snippet('a')],
          'Loki negou.',
        ),
      )
        .split('\n')
        .filter((l) => l.trim())
        .sort();
    expect(lines()).toEqual(lines(speechPromptV3));
  });
});
