import { describe, expect, it } from 'vitest';
import {
  chunkDocument,
  embeddingText,
  KnowledgeDocumentError,
  parseKnowledgeDocument,
} from './knowledge-document.js';

const doc = (header: string, body = '## Seção\n\nTexto.') => `---\n${header}\n---\n\n${body}\n`;

describe('parseKnowledgeDocument', () => {
  it('reads the header and splits the body into ## sections', () => {
    const parsed = parseKnowledgeDocument(
      'norse/deuses',
      doc(
        'title: Os deuses\nsource: Gylfaginning\nknown_by: public\ncase: death-of-baldr',
        'Introdução ignorada.\n\n## Odin\n\nO pai de todos.\n\n## Loki\n\nO trapaceiro.',
      ),
    );
    expect(parsed).toMatchObject({
      id: 'norse/deuses',
      title: 'Os deuses',
      source: 'Gylfaginning',
      public: true,
      knownBy: [],
      caseId: 'death-of-baldr',
    });
    expect(parsed.sections).toEqual([
      { heading: 'Odin', body: 'O pai de todos.' },
      { heading: 'Loki', body: 'O trapaceiro.' },
    ]);
  });

  it('restricts the document to the listed suspects', () => {
    const parsed = parseKnowledgeDocument('x', doc('title: T\nsource: S\nknown_by: freya, loki'));
    expect(parsed).toMatchObject({ public: false, knownBy: ['freya', 'loki'], caseId: null });
  });

  it('fails loudly on a broken header (better than indexing it wrong)', () => {
    expect(() => parseKnowledgeDocument('x', '## Sem cabeçalho')).toThrow(KnowledgeDocumentError);
    expect(() => parseKnowledgeDocument('x', doc('title: T\nsource: S'))).toThrow(/known_by/);
    expect(() =>
      parseKnowledgeDocument('x', doc('title: T\nsource: S\nknown_by: public', 'Sem seções.')),
    ).toThrow(/seção/);
  });
});

describe('chunkDocument', () => {
  const base = 'title: Os deuses\nsource: S\nknown_by: tyr';

  it('makes one chunk per section, with the document title as context', () => {
    const chunks = chunkDocument(
      parseKnowledgeDocument('norse/d', doc(base, '## Odin\n\nUm.\n\n## Tyr\n\nDois.')),
    );
    expect(chunks.map((c) => [c.id, c.title, c.content])).toEqual([
      ['norse/d#0', 'Os deuses — Odin', 'Um.'],
      ['norse/d#1', 'Os deuses — Tyr', 'Dois.'],
    ]);
    expect(chunks[0]).toMatchObject({ public: false, knownBy: ['tyr'], documentId: 'norse/d' });
    expect(embeddingText(chunks[0]!)).toBe('Os deuses — Odin\nUm.');
  });

  it('splits a long section on paragraph boundaries, never mid-sentence', () => {
    const p = (n: number) => `Parágrafo ${n} ${'x'.repeat(40)}.`;
    const body = `## Longa\n\n${p(1)}\n\n${p(2)}\n\n${p(3)}`;
    const chunks = chunkDocument(parseKnowledgeDocument('d', doc(base, body)), 120);
    expect(chunks.map((c) => c.content)).toEqual([`${p(1)}\n\n${p(2)}`, p(3)]);
  });

  it('joins lines of the same paragraph (markdown line breaks are not meaning)', () => {
    const chunks = chunkDocument(
      parseKnowledgeDocument('d', doc(base, '## S\n\nUma frase\nquebrada.')),
    );
    expect(chunks[0]!.content).toBe('Uma frase quebrada.');
  });
});
