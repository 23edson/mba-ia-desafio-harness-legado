# Ambiente, Subida e Isolamento entre Worktrees

Como o Balcão sobe sozinho a partir de um clone limpo e mantém múltiplas cópias (worktrees) isoladas.

## Comandos
- **Subir**: `./scripts/up.sh`
- **Derrubar**: `./scripts/down.sh` (ou `./scripts/down.sh --clean` ao descartar uma cópia para remover também o volume Docker)

## O que `./scripts/up.sh` faz
1. Valida `Node.js >= 22` e configura `git config core.hooksPath .githooks`.
2. Gera um identificador único por cópia (`.runtime/env.json`) e escolhe 3 portas livres (`DB_PORT`, `API_PORT`, `WEB_PORT`) usando lock atômico em `/tmp/balcao-ports.lock` e `net.createServer()` em Node (sem `lsof`/`flock`/`md5sum`).
3. Cria pasta de anexos isolada em `.runtime/uploads` e gera `api/.env` local com `AI_MODE=fake` e `CORS_ORIGIN` apontando para o front da própria cópia.
4. Instala dependências ausentes com `npm ci` (preservando os `package-lock.json`).
5. Sobe Postgres isolado via `docker compose -p balcao_<id> up -d --wait`, gera o Prisma Client, aplica migrations (com retry) e roda a seed idempotente (`api/prisma/seed.ts`).
6. Inicia API, worker (`api/src/jobs/triage-worker.ts`) e front (`web/`, com `VITE_API_URL` apontando para a API da própria cópia) em grupos de processo separados, aguarda readiness e imprime os endereços, o banco e a pasta de anexos.

## O que `./scripts/down.sh` faz
- Encerra os grupos de processo (API, worker e front) gravados em `.runtime/pids.json` da cópia atual, derruba apenas o projeto Compose `balcao_<id>` e valida que as portas da cópia foram liberadas.

## Observação sobre variáveis fora de `src/`
- `api/prisma/seed.ts` lê `DATABASE_URL` do `api/.env` via `tsx --env-file=.env`.
- `web/vite.config.ts` lê `WEB_PORT` do ambiente do processo iniciado pelo `up.sh`.
