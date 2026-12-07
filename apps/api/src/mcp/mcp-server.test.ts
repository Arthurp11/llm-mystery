import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INVESTIGATION_RULES } from '@mystery/domain';
import { loadLoreDocuments, NORSE_LORE } from '@mystery/infrastructure';
import { createContainer } from '../container.js';
import { createMcpServer } from './mcp-server.js';

/**
 * Um cliente MCP DE VERDADE conversando com o servidor por um transporte em memória:
 * testa o protocolo inteiro (listar, chamar, validar), sem processo nem stdio.
 * Diálogo pelo roteiro fixo: rápido e previsível, sem LLM.
 */
/** Os campos que os testes leem do structuredContent (cada tool devolve uma parte). */
interface ToolData {
  investigationId: string;
  suspects: { id: string }[];
  examinables: { id: string }[];
  maxQuestions: number;
  isNew: boolean;
  remainingQuestions: number;
}

describe('servidor MCP', () => {
  let client: Client;

  beforeEach(async () => {
    const lore = await loadLoreDocuments(NORSE_LORE.dir, NORSE_LORE.prefix);
    const server = createMcpServer(createContainer(), lore);
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'teste', version: '0.0.0' });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  });
  afterEach(() => client.close());

  const call = async (name: string, args: Record<string, unknown>) => {
    const res = await client.callTool({ name, arguments: args });
    const text = (res.content as { type: string; text: string }[])[0]?.text ?? '';
    return { isError: res.isError === true, text, data: res.structuredContent as ToolData };
  };

  it('expõe as quatro ações do jogo como tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'accuse',
      'examine_clue',
      'interrogate_suspect',
      'start_investigation',
    ]);
    expect(tools.find((t) => t.name === 'accuse')?.annotations?.destructiveHint).toBe(true);
  });

  it('joga uma partida inteira: começar, examinar, interrogar e acusar', async () => {
    const start = await call('start_investigation', { caseId: 'death-of-hreidmar' });
    expect(start.isError).toBe(false);
    const { investigationId, examinables, suspects } = start.data;
    expect(suspects.map((s: { id: string }) => s.id)).toContain('fafnir');
    // O que o jogador vê, e nada mais: o culpado não aparece no começo.
    expect(start.text).not.toMatch(/culprit/i);

    const early = await call('accuse', { investigationId, suspectId: 'fafnir', reasoning: 'x' });
    expect(early).toMatchObject({ isError: true });
    expect(early.text).toMatch(/^NOT_ENOUGH_CLUES: /); // com dica para o modelo se corrigir

    for (const e of examinables.slice(0, 2)) {
      const res = await call('examine_clue', { investigationId, clueId: e.id });
      expect(res.data.isNew).toBe(true);
    }
    const talk = await call('interrogate_suspect', {
      investigationId,
      suspectId: 'regin',
      question: 'Onde você estava?',
    });
    expect(talk.data.remainingQuestions).toBe(start.data.maxQuestions - 1);

    const verdict = await call('accuse', {
      investigationId,
      suspectId: 'fafnir',
      reasoning: 'A ferida de espada e o martelo apontam para Fafnir.',
    });
    expect(verdict.data).toMatchObject({ correct: true, status: 'solved' });
  });

  it('erros do jogo e ids ruins viram isError, nunca exceção', async () => {
    expect(await call('examine_clue', { investigationId: '   ', clueId: 'x' })).toMatchObject({
      isError: true,
      text: expect.stringMatching(/^INVESTIGATION_NOT_FOUND/),
    });
    const start = await call('start_investigation', { caseId: 'death-of-sigurd' });
    const wrong = await call('interrogate_suspect', {
      investigationId: start.data.investigationId,
      suspectId: 'loki', // existe, mas em outro caso
      question: 'Oi',
    });
    expect(wrong.text).toMatch(/^UNKNOWN_SUSPECT/);
    // O schema usa o limite do domínio: pergunta longa é recusada antes do caso de uso.
    const long = await call('interrogate_suspect', {
      investigationId: start.data.investigationId,
      suspectId: 'gunnar',
      question: 'a'.repeat(INVESTIGATION_RULES.maxQuestionLength + 1),
    });
    expect(long.isError).toBe(true);
    // Raciocínio vazio: erro do domínio, com dica para o modelo.
    const empty = await call('accuse', {
      investigationId: start.data.investigationId,
      suspectId: 'gunnar',
      reasoning: '   ',
    });
    expect(empty.text).toMatch(/^(EMPTY_REASONING|NOT_ENOUGH_CLUES): \S/);
    // Validação do schema (slug): o SDK recusa antes de chegar ao caso de uso.
    const bad = await call('start_investigation', { caseId: 'Death Of Baldr' });
    expect(bad.isError).toBe(true);
  });

  it('a lore exposta é só a pública: nada de segredos de suspeito', async () => {
    const { resources } = await client.listResources();
    const uris = resources.map((r) => r.uri);
    expect(uris).toContain('lore://norse/baldr'); // known_by: public
    expect(uris).not.toContain('lore://norse/andvari'); // known_by: andvari
    expect(uris).not.toContain('lore://norse/brisingamen'); // known_by: freya, loki, heimdall

    const baldr = await client.readResource({ uri: 'lore://norse/baldr' });
    expect((baldr.contents[0] as { text: string }).text).toMatch(/^# /);
    await expect(client.readResource({ uri: 'lore://norse/andvari' })).rejects.toThrow();
  });

  it('oferece um prompt para começar a partida', async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name)).toEqual(['investigar']);
    const prompt = await client.getPrompt({
      name: 'investigar',
      arguments: { caseId: 'death-of-baldr' },
    });
    expect(JSON.stringify(prompt.messages)).toContain('death-of-baldr');
  });
});
