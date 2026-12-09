# Arquitetura do Balcão

Visão de camadas, entradas fixas e regras de dependência do repositório.

## Camadas e Fluxo de Dependência

```text
web/src/  ──(HTTP JSON / Multipart)──▶  api/src/http/  ──▶  api/src/services/  ──▶  api/src/repositories/
                                              │                     │                        │
                                              ▼                     ▼                        ▼
                                       api/src/config/       api/src/domain/          Prisma / Postgres
                                                                    ▲
                                                             api/src/integrations/ (openai)
```

## Responsabilidades por Pasta

### `api/src/` (Express + Prisma + TypeScript)
- `main.ts`: ponto de entrada da API HTTP e *composition root* (instancia repositórios/serviços e injeta na camada HTTP).
- `jobs/triage-worker.ts`: processo separado que consome chamados `triageStatus = 'pending'` e aciona `integrations/ai-client.ts`.
- `config/`: leitura e validação (`zod`) de variáveis de ambiente (`process.env`). Nenhuma outra pasta de `api/src/` lê `process.env`.
- `domain/`: tipos puros de domínio e erros de aplicação independentes de Express/HTTP.
- `http/`: rotas Express, middlewares (`auth.ts`), `app.ts` e tradução de erros de domínio para resposta HTTP (`errors.ts`). Não importa `@prisma/client` nem `repositories/`.
- `services/`: regras de negócio puras e testes unitários (`*.test.ts` sem banco). Não importa `express`, `multer`, `http/` nem `openai`.
- `repositories/`: acesso ao Postgres via Prisma Client (`prisma.ts`).
- `integrations/`: cliente de IA (`ai-client.ts`), único local autorizado a importar `openai`; modo padrão `AI_MODE=fake` sem chave.

### `web/src/` (React + Vite)
- `main.tsx`: entrada da aplicação React.
- `config/`: único local em `web/src/` autorizado a ler `import.meta.env`.
- `api/`, `components/`, `pages/`, `utils/`: consomem a API via HTTP mantendo tipos próprios no front (proibido importar arquivos de `api/`, inclusive `import type`).

## Pastas e Entradas Fixas (Não Renomear / Não Mover)
- `api/src/main.ts`, `api/src/config/`, `api/src/domain/`, `api/src/http/`, `api/src/services/`, `api/src/repositories/`, `api/src/integrations/`, `api/src/jobs/triage-worker.ts`, `api/src/**/*.test.ts`
- `web/src/`, `web/src/main.tsx`

## Wiring
- `api/src/main.ts` conecta repositórios (`api/src/repositories/`), serviços (`api/src/services/`) e a camada HTTP (`api/src/http/app.ts`).

## Como Verificar
- Typecheck: `cd api && npx tsc --noEmit` e `cd web && npx tsc --noEmit`
- Testes unitários da API: `cd api && npm test`
- Contrato HTTP completo (com API e worker no ar): `cd blackbox && npm ci && API_URL=<url> npm test`
