import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('uses safe defaults when nothing is set', () => {
    expect(loadConfig({})).toEqual({ API_PORT: 3333, API_HOST: '127.0.0.1' });
  });

  it('treats empty values as unset', () => {
    expect(loadConfig({ API_PORT: '', API_HOST: '' })).toEqual({
      API_PORT: 3333,
      API_HOST: '127.0.0.1',
    });
  });

  it('parses a valid port', () => {
    expect(loadConfig({ API_PORT: '4000' }).API_PORT).toBe(4000);
  });

  it.each(['abc', '0', '70000', '3.5'])('fails fast on invalid port %s', (port) => {
    expect(() => loadConfig({ API_PORT: port })).toThrow(/Configuração inválida/);
  });
});
