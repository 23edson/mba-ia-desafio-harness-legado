# Balcão

Central de chamados com triagem assíncrona por IA (modo `fake` por padrão). Este repositório traz o Balcão refatorado e protegido por um harness completo para desenvolvimento paralelo por agentes em múltiplas worktrees.

- `api/`: API Express + Prisma + Postgres e worker de triagem (`api/src/jobs/triage-worker.ts`).
- `web/`: front React + Vite.
- `blackbox/`: suíte caixa-preta do contrato HTTP.
- `kit-gates/`: verificador oficial das invariantes `G1`–`G10`.

---

## Como rodar

### Pré-requisitos
- **Node.js `>= 22`** (LTS)
- **Docker** com `docker compose`
- **Git** e **Bash** (Linux ou macOS; no Windows, use WSL)

### Subir o ambiente (clone limpo ou worktree)

```bash
./scripts/up.sh
```

Em um único comando, o `./scripts/up.sh` valida o Node `>= 22`, ativa o hook do Git (`.githooks`), instala dependências com `npm ci` quando ausentes, escolhe portas livres isoladas, sobe Postgres em container exclusivo da cópia, aplica migrations, executa a seed idempotente e inicia API, worker e front. Ao final, informa na saída:
- endereço do **Front** (`http://localhost:<webPort>`);
- endereço da **API** (`http://localhost:<apiPort>`);
- string de conexão do **Banco** e nome do projeto Docker (`balcao_<id>`);
- caminho absoluto da pasta de **Anexos** daquela cópia (`.runtime/uploads`).

Rodar `./scripts/up.sh` novamente sem derrubar antes reinicia apenas os processos da cópia, mantendo dados e contas da seed intactos.

### Derrubar o ambiente

```bash
./scripts/down.sh
```

Encerra somente a API, o worker, o front e o container Postgres da cópia atual, liberando as portas sem afetar outras worktrees em execução (os dados ficam preservados para re-subida; passe `--clean` para remover também o volume Docker da cópia).

### Rodar os gates

```bash
./scripts/gates.sh
```

Executa todas as verificações (`G1`–`G13`) sem parar na primeira falha, exibindo uma linha por violação (`<ID> <arquivo>`) e saindo com código `0` apenas quando todas passam.

---

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

---

## Gates

| ID | Regra | Ferramenta |
|---|---|---|
| `G1` | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| `G2` | Lint sem erro nem warning em `api/` e `web/` (inclui var/import sem uso e `any` explícito) | ESLint (`--max-warnings=0`) |
| `G3` | Testes unitários da API (`api/src/**/*.test.ts`) passam sem banco | Vitest |
| `G4` | Nada em `api/src/http/` importa `@prisma/client` nem `api/src/repositories/` | Dependency Cruiser + checagem de imports |
| `G5` | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint AST (`no-restricted-syntax` / `properties`) |
| `G6` | Nada em `api/src/services/` importa `express`, `multer` nem `api/src/http/` (incl. `import type`) | Dependency Cruiser (`tsPreCompilationDeps: true`) + ESLint + resolver |
| `G7` | Pacote `openai` só importado em `api/src/integrations/` | Dependency Cruiser + resolver |
| `G8` | Nada em `web/` importa arquivos de `api/` (incl. `import type`) | Dependency Cruiser (`tsPreCompilationDeps: true`) + resolver |
| `G9` | Zero import circular em `api/src/` e `web/src/` | Dependency Cruiser |
| `G10` | Zero arquivo, export (incl. tipo) ou dependência declarada sem uso em `api/` e `web/` | Knip (`*.test.ts` como entrada) |
| `G11` | **Própria — Meta-integridade**: zero supressões (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) e configs sem relaxamentos/ignores em `api/src` ou `web/src` | Scanner de disco + auditoria de configs em `scripts/gates.mjs` |
| `G12` | **Própria — Isolamento**: proíbe `localhost:4000`/`5173`/`5432`, `127.0.0.1` e `/tmp/balcao` fora de `api/src/config/` e `web/src/config/` | Scanner de disco em `scripts/gates.mjs` |
| `G13` | **Própria — Documentação viva**: `AGENTS.md` com até 60 linhas e todos os caminhos/links citados existentes | Validador em `scripts/gates.mjs` |

Validação com o kit oficial (`kit-gates/verificar.sh`): **19/19 violações `barrada`** com linha de base verde (`exit 0`).

### Como aplicar as violações das regras próprias (`G11`–`G13`)

Os modelos ficam versionados fora de `src/` em [docs/regras-proprias/](./docs/regras-proprias/) e são aplicados/desfeitos via [scripts/violacao.sh](./scripts/violacao.sh):

```bash
> Como `G11` e `G12` criam um arquivo isolado sem consumidores para demonstrar a regra, o `gates.sh` também lista `G10` para esse mesmo arquivo.

# Testar G11 (comentário de supressão)
./scripts/violacao.sh G11 aplicar
./scripts/gates.sh   # falha com: G10 e G11 em api/src/services/violacao-g11.ts
./scripts/violacao.sh G11 desfazer

# Testar G12 (endereço fixo fora de config/)
./scripts/violacao.sh G12 aplicar
./scripts/gates.sh   # falha com: G10 e G12 em api/src/services/violacao-g12.ts
./scripts/violacao.sh G12 desfazer

# Testar G13 (caminho inexistente no AGENTS.md)
./scripts/violacao.sh G13 aplicar
./scripts/gates.sh   # falha com: G13 AGENTS.md
./scripts/violacao.sh G13 desfazer
```

---

## Decisões

### Isolamento entre cópias (worktrees)
- **Identidade e portas livres via Node puro** ([scripts/lib/runtime.mjs](./scripts/lib/runtime.mjs)): sem depender de `lsof`, `flock`, `nc` ou `md5sum`, cada cópia gera um ID aleatório persistido em `.runtime/env.json`, escolhe `DB_PORT`, `API_PORT` e `WEB_PORT` livres usando `net.createServer()` sob locks atômicos (`mkdir` em `.runtime/lock` e `/tmp/balcao-ports.lock`), isola o container Postgres via `docker compose -p balcao_<id>` e grava anexos em `<copia>/.runtime/uploads`.
- **Front e CORS dinâmicos**: `api/src/http/app.ts` lê `CORS_ORIGIN` de `api/src/config/env.ts`; o `up.sh` injeta `WEB_PORT` e `VITE_API_URL` no processo do Vite (`web/src/config/env.ts`).
- **Processos e seed**: API, worker e Vite iniciam em grupos de processo separados (`detached: true`) e são encerrados pelo grupo (`process.kill(-pid)`) no `down.sh`; [api/prisma/seed.ts](./api/prisma/seed.ts) usa `upsert` e criação condicional de chamados iniciais para permitir re-subidas sem erro nem duplicação.

### Arquitetura e correção das violações legadas

```text
web/src/  ──(HTTP)──▶  api/src/http/  ──▶  api/src/services/  ──▶  api/src/repositories/
                             │                     │                        │
                             ▼                     ▼                        ▼
                      api/src/config/       api/src/domain/          Prisma / Postgres
                                                   ▲
                                            api/src/integrations/ (openai)
```

- **`G4`, `G6`, `G7`**: criado [api/src/domain/errors.ts](./api/src/domain/errors.ts) (`AppError`) mapeado no `errorHandler`; `AttachmentService` desacoplado do `Request` do Express; sugestão de resposta via OpenAI movida da rota para `integrations/ai-client.ts` via `TicketService`; acesso a banco nas rotas de saúde e estatísticas movido para `HealthService`/`StatsService` e repositórios dedicados; [api/src/main.ts](./api/src/main.ts) atua como *composition root* injetando dependências em `createApp`.
- **`G8`, `G9`, `G5`, `G2`, `G1`, `G10`**: tipos compartilhados duplicados no contrato de `web/src/api/tickets.ts`; ciclo `ticket-service` ↔ `notification-service` quebrado passando a referência formatada; variáveis de ambiente centralizadas em `api/src/config/env.ts` e `web/src/config/env.ts`; todos os `any` e warnings removidos com tipagem estrita; `legacy-sla.ts`, exports mortos, `lodash` e `axios` removidos.

### Documentação para agentes e hook Git
- [AGENTS.md](./AGENTS.md) substitui o manual longo por um índice de **46 linhas** (*progressive disclosure* apontando para [docs/](./docs/)).
- [CLAUDE.md](./CLAUDE.md) e [GEMINI.md](./GEMINI.md) apontam para `AGENTS.md` (com [.gemini/settings.json](./.gemini/settings.json) configurando o contexto do Gemini CLI).
- [.githooks/pre-commit](./.githooks/pre-commit) (ativado automaticamente pelo `up.sh` via `core.hooksPath`) executa tipo (`G1`) e lint (`G2`) antes de cada commit.

---

## Registro de incidentes

Veja os incidentes reais ocorridos durante a construção do harness, suas correções mecânicas e os respectivos commits em [docs/incidentes.md](./docs/incidentes.md).
