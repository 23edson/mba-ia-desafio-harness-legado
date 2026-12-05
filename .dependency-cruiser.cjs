/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'G4-no-prisma-or-repos-in-http',
      severity: 'error',
      comment: 'api/src/http/ nao pode importar @prisma/client nem api/src/repositories/',
      from: { path: '^api/src/http/' },
      to: { path: '(@prisma/client|^api/src/repositories/)' },
    },
    {
      name: 'G6-no-express-multer-http-in-services',
      severity: 'error',
      comment: 'api/src/services/ nao pode importar express, multer nem api/src/http/',
      from: { path: '^api/src/services/' },
      to: { path: '(^api/src/http/|node_modules/(express|multer)(/|$))' },
    },
    {
      name: 'G7-openai-only-in-integrations',
      severity: 'error',
      comment: 'openai so pode ser importado em api/src/integrations/',
      from: { path: '^(api|web)/src/', pathNot: '^api/src/integrations/' },
      to: { path: 'node_modules/openai(/|$)' },
    },
    {
      name: 'G8-no-api-in-web',
      severity: 'error',
      comment: 'web/ nao pode importar arquivos de api/',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9-no-circular',
      severity: 'error',
      comment: 'Nenhum import circular em api/src/ ou web/src/',
      from: { path: '^(api|web)/src/' },
      to: { circular: true },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    doNotFollow: { path: '(^|/)node_modules(/|$)' },
    exclude: { path: '(^|/)(dist|\\.runtime|kit-gates|blackbox)(/|$)' },
  },
}
