import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const DEFAULTS = {
  API_PORT: 3333,
  API_HOST: '127.0.0.1',
  DIALOGUE: 'llm',
  OLLAMA_BASE_URL: 'http://localhost:11434',
  OLLAMA_MODEL: 'qwen3:8b',
  LLM_TIMEOUT_MS: 60_000,
  RAG: 'on',
  MEMORY: 'off',
  JUDGE: 'on',
  TRACES: 'on',
  GUARDRAILS: 'on',
  EMBEDDING_MODEL: 'qwen3-embedding:0.6b',
  DATABASE_URL: 'postgres://mystery:mystery@localhost:5433/mystery',
};

describe('loadConfig', () => {
  it('uses safe defaults when nothing is set', () => {
    expect(loadConfig({})).toEqual(DEFAULTS);
  });

  it('treats empty values as unset', () => {
    expect(loadConfig({ API_PORT: '', API_HOST: '', OLLAMA_MODEL: '' })).toEqual(DEFAULTS);
  });

  it('reads the LLM settings', () => {
    const config = loadConfig({
      DIALOGUE: 'scripted',
      OLLAMA_MODEL: 'gemma4:12b',
      LLM_TIMEOUT_MS: '5000',
    });
    expect(config).toMatchObject({
      DIALOGUE: 'scripted',
      OLLAMA_MODEL: 'gemma4:12b',
      LLM_TIMEOUT_MS: 5000,
    });
  });

  it.each([
    ['DIALOGUE', 'gpt'],
    ['OLLAMA_BASE_URL', 'nao-e-url'],
    ['LLM_TIMEOUT_MS', '-1'],
  ])('fails fast on invalid %s', (key, value) => {
    expect(() => loadConfig({ [key]: value })).toThrow(/Configuração inválida/);
  });

  it('parses a valid port', () => {
    expect(loadConfig({ API_PORT: '4000' }).API_PORT).toBe(4000);
  });

  it.each(['abc', '0', '70000', '3.5'])('fails fast on invalid port %s', (port) => {
    expect(() => loadConfig({ API_PORT: port })).toThrow(/Configuração inválida/);
  });
});
