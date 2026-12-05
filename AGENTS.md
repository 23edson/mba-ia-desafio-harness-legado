# Balcão — AGENTS.md

Porta de entrada para agentes neste repositório (`CLAUDE.md` e `GEMINI.md` apontam para cá).

## Topologia e Pastas Fixas (Não Mover/Renomear)
- `api/` (Express + Prisma + Postgres): `src/main.ts`, `src/config/`, `src/domain/`, `src/http/`, `src/services/`, `src/repositories/`, `src/integrations/`, `src/jobs/triage-worker.ts`, `src/**/*.test.ts`, `prisma/seed.ts`.
- `web/` (React + Vite): `src/`, entrada `src/main.tsx`.
- `blackbox/`: suíte caixa-preta da API (`API_URL=<url> npm test`).
- `kit-gates/`: validador oficial dos gates (`bash kit-gates/verificar.sh . "<comando>"`).

## Comandos Atuais
- **Instalar sem alterar lockfiles** (exige Node `>= 22`): `npm ci` em `api/`, `web/` e `blackbox/`.
- **Typecheck**: `npx tsc --noEmit` em `api/` e `web/`.
- **Testes unitários da API**: `npm test` em `api/`.
- **Subida manual atual**: `docker compose up -d`, `npx prisma migrate deploy && npm run seed` em `api/`, `npm run dev` e `npm run worker` em `api/`, `npm run dev` em `web/` (substituído na Fase 2 por scripts únicos).
- **IA**: modo fake por padrão (`AI_MODE=fake`), sem chave externa.

## Contas da Seed
- `admin@balcao.dev` / `Admin@123` (`admin`)
- `agente@balcao.dev` / `Agente@123` (`agent`)
- `cliente@balcao.dev` / `Cliente@123` (`customer`)

## Regras de Camada e Invariantes (`G1`–`G13`)
- `G1`/`G2`: zero erro de tipo; lint sem erro/warning (sem var/import sem uso nem `any`).
- `G3`: unitários `api/src/**/*.test.ts` passam sem banco.
- `G4`: `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/`.
- `G5`: `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/`.
- `G6`: `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (nem `import type`).
- `G7`: `openai` só em `api/src/integrations/`.
- `G8`: `web/` não importa `api/` (nem `import type`).
- `G9`/`G10`: zero ciclo e zero arquivo, export (incl. tipo) ou dependência sem uso.
- `G11`–`G13`: zero supressão/enfraquecimento de gate; zero endereço/porta/caminho fixo fora de `config/`; `AGENTS.md` ≤ 60 linhas com caminhos válidos.

## Regras de Trabalho (RTK + Ponytail + Context7)
1. **RTK**: priorize `rtk` em comandos (`rtk git status`, `rtk ls`, `rtk grep`); use o bruto só se não houver equivalente.
2. **Ponytail**: menor mudança completa sem alterar comportamento HTTP/visual; preserve validação, isolamento e contratos.
3. **Context7 MCP**: consulte `resolve-library-id` + `query-docs` antes de configurar `eslint`, `dependency-cruiser`, `knip`, `vitest`, `prisma` ou `vite`.
4. **Incidentes**: erro real de agente gera ajuste dedicado no harness + registro com hash em [docs/incidentes.md](./docs/incidentes.md).

## Detalhes (*Progressive Disclosure*)
- Camadas e responsabilidades: [docs/arquitetura.md](./docs/arquitetura.md)
- Regras detalhadas dos gates: [docs/regras-gates.md](./docs/regras-gates.md)
- Histórico de incidentes: [docs/incidentes.md](./docs/incidentes.md)
