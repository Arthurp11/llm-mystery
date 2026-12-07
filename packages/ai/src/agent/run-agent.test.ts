import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { ChatTurn, LlmMessage } from '../llm-client.js';
import { FakeLlmClient } from '../testing/fake-llm-client.js';
import { runAgent, type AgentTool, type FinishTool } from './run-agent.js';

const lembrar = (): AgentTool & { execute: ReturnType<typeof vi.fn> } => ({
  name: 'lembrar',
  description: 'Busca na memória.',
  parameters: z.object({ assunto: z.string().min(1) }),
  execute: vi.fn(async ({ assunto }: { assunto: string }) => `fatos sobre ${assunto}`),
});
const decidir: FinishTool = {
  name: 'decidir',
  description: 'Entrega a decisão final.',
  parameters: z.object({ pista: z.enum(['a', 'nenhuma']) }),
};

const call = (name: string, args: unknown): ChatTurn => ({
  content: '',
  toolCalls: [{ name, arguments: args }],
});
const say = (content: string): ChatTurn => ({ content, toolCalls: [] });
const start: LlmMessage[] = [{ role: 'user', content: 'Do que era feita a corrente?' }];

const run = (turns: ChatTurn[], tool = lembrar(), maxSteps = 4) => {
  const llm = new FakeLlmClient([], turns);
  const outcome = runAgent({
    llm,
    messages: start,
    tools: [tool],
    finish: decidir,
    maxSteps,
    temperature: 0,
  });
  return { llm, tool, outcome };
};

describe('runAgent (loop ReAct)', () => {
  it('acts, observes the result and then decides', async () => {
    const { llm, tool, outcome } = run([
      call('lembrar', { assunto: 'Gleipnir' }),
      call('decidir', { pista: 'nenhuma' }),
    ]);
    expect(await outcome).toEqual({
      kind: 'finished',
      decision: { pista: 'nenhuma' },
      steps: [
        { tool: 'lembrar', arguments: { assunto: 'Gleipnir' }, result: 'fatos sobre Gleipnir' },
      ],
    });
    expect(tool.execute).toHaveBeenCalledWith({ assunto: 'Gleipnir' });
    // Na 2ª volta, o modelo vê o próprio pedido e o resultado (a "observação").
    expect(llm.toolRequests[1]!.messages.slice(1)).toEqual([
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ name: 'lembrar', arguments: { assunto: 'Gleipnir' } }],
      },
      { role: 'tool', toolName: 'lembrar', content: 'fatos sobre Gleipnir' },
    ]);
  });

  it('offers every tool plus the finish tool to the model', async () => {
    const { llm, outcome } = run([call('decidir', { pista: 'a' })]);
    await outcome;
    expect(llm.toolRequests[0]!.tools.map((t) => t.name)).toEqual(['lembrar', 'decidir']);
  });

  it('never runs a tool with invalid arguments: the model gets the error and can fix it', async () => {
    const { tool, outcome } = run([
      call('lembrar', { assunto: '' }),
      call('lembrar', { assunto: 'Fenrir' }),
      call('decidir', { pista: 'nenhuma' }),
    ]);
    const result = await outcome;
    expect(tool.execute).toHaveBeenCalledTimes(1);
    expect(result.steps[0]!.result).toMatch(/^ERRO: argumentos inválidos/);
    expect(result.kind).toBe('finished');
  });

  it('rejects an invalid final decision and lets the model try again', async () => {
    const result = await run([
      call('decidir', { pista: 'inventada' }),
      call('decidir', { pista: 'a' }),
    ]).outcome;
    expect(result).toMatchObject({ kind: 'finished', decision: { pista: 'a' } });
    expect(result.steps[0]!.result).toMatch(/^ERRO/);
  });

  it('tells the model when it asks for a tool that does not exist', async () => {
    const result = await run([call('hackear', {}), call('decidir', { pista: 'a' })]).outcome;
    expect(result.steps[0]!.result).toMatch(/não existe. Use só: lembrar/);
  });

  it('does not run the same call twice (loop guard)', async () => {
    const { tool, outcome } = run([
      call('lembrar', { assunto: 'Fenrir' }),
      call('lembrar', { assunto: 'Fenrir' }),
      call('decidir', { pista: 'a' }),
    ]);
    const result = await outcome;
    expect(tool.execute).toHaveBeenCalledTimes(1);
    expect(result.steps[1]!.result).toMatch(/já fez exatamente isso/);
  });

  it('stops at the step ceiling (a small model can loop forever)', async () => {
    const turns = ['a', 'b', 'c', 'd'].map((x) => call('lembrar', { assunto: x }));
    const result = await run(turns, lembrar(), 3).outcome;
    expect(result).toMatchObject({ kind: 'exhausted' });
    expect(result.steps).toHaveLength(3);
  });

  it('reports a plain text answer when the model skips the finish tool', async () => {
    expect(await run([say('Bom dia, völva.')]).outcome).toEqual({
      kind: 'answered',
      content: 'Bom dia, völva.',
      steps: [],
    });
  });
});
