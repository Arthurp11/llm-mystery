/**
 * Regras de arquitetura verificadas automaticamente (pnpm arch).
 * Se alguém quebrar a regra de dependência da Clean Architecture, o CI falha.
 *
 *   domain  ←  application  ←  infrastructure  ←  apps
 */
const notTests = '\\.test\\.ts$|/testing/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-is-pure',
      comment:
        'O domínio não pode importar NADA de fora dele: nem npm, nem Node, nem outros pacotes.',
      severity: 'error',
      from: { path: '^packages/domain/src', pathNot: notTests },
      to: { pathNot: '^packages/domain/src' },
    },
    {
      name: 'application-depends-only-on-domain',
      comment: 'A aplicação só conhece o domínio. Banco, LLM e HTTP entram via ports (interfaces).',
      severity: 'error',
      from: { path: '^packages/application/src', pathNot: notTests },
      to: { pathNot: '^packages/(application|domain)/src' },
    },
    {
      name: 'packages-never-import-apps',
      comment: 'Bibliotecas não podem depender de apps (a seta só aponta para dentro).',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'game-does-not-touch-backend',
      comment: 'O jogo (navegador) fala com a API por HTTP; só pode importar os contratos.',
      severity: 'error',
      from: { path: '^apps/game/src' },
      to: { path: '^packages/(domain|application|infrastructure)/' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(dist|node_modules|\\.turbo)/' },
    tsConfig: { fileName: 'tsconfig.base.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
};
