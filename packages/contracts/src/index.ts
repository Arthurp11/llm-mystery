/**
 * @mystery/contracts
 *
 * Schemas zod compartilhados entre o jogo (front) e a API (back).
 * Um único schema gera o tipo TypeScript E valida os dados em runtime.
 *
 * Não depende do domínio de propósito: o jogo roda no navegador e só pode
 * conhecer o formato dos dados trocados, nunca as regras.
 */
export * from './health.js';
export * from './investigations.js';
