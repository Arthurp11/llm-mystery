import { existsSync } from 'node:fs';
import { loadConfig } from '../config.js';
import { createEmbedder, createKnowledgeBase } from '../knowledge.js';

/** Monta banco + embedder + base de conhecimento para os scripts de linha de comando. */
export function knowledgeSetup() {
  const rootEnv = new URL('../../../../.env', import.meta.url);
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  const config = loadConfig(process.env);
  const mode = process.env.MODE === 'vector' ? 'vector' : 'hybrid';
  const { db, knowledge } = createKnowledgeBase(config, { mode });
  return { config, db, embedder: createEmbedder(config), knowledge };
}
