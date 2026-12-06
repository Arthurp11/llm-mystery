import { describe, expect, it, vi } from 'vitest';
import type { KnowledgeBase, KnowledgeQuery } from '@mystery/application';
import { LlmError } from '@mystery/ai';
import { CaseId, SuspectId } from '@mystery/domain';
import { FailSoftKnowledgeBase } from './fail-soft-knowledge-base.js';

const query: KnowledgeQuery = {
  caseId: CaseId('c'),
  suspectId: SuspectId('tyr'),
  question: 'Oi?',
  limit: 3,
};
const failing = (error: Error): KnowledgeBase => ({ search: () => Promise.reject(error) });
const withCode = (message: string, code: string) => Object.assign(new Error(message), { code });

describe('FailSoftKnowledgeBase', () => {
  it('passes the results through when the search works', async () => {
    const snippet = { id: 'a', title: 't', content: 'c', source: 's', score: 1 };
    const kb = new FailSoftKnowledgeBase({ search: async () => [snippet] });
    expect(await kb.search(query)).toEqual([snippet]);
  });

  it.each([
    ['embedder off', new LlmError('Ollama fora do ar')],
    ['Postgres off', withCode('connect ECONNREFUSED', 'ECONNREFUSED')],
    ['table missing (forgot to migrate)', withCode('relation does not exist', '42P01')],
  ])('answers with no memories when the infrastructure fails (%s)', async (_, error) => {
    const onFailure = vi.fn();
    const kb = new FailSoftKnowledgeBase(failing(error), onFailure);
    expect(await kb.search(query)).toEqual([]);
    expect(onFailure).toHaveBeenCalledWith(error);
  });

  it('does NOT hide bugs in our code', async () => {
    const onFailure = vi.fn();
    const kb = new FailSoftKnowledgeBase(failing(new TypeError('x is undefined')), onFailure);
    await expect(kb.search(query)).rejects.toBeInstanceOf(TypeError);
    expect(onFailure).not.toHaveBeenCalled();
  });
});
