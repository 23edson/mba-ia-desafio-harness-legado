# Balcão — AGENTS.md

Porta de entrada para agentes neste repositório (`CLAUDE.md` e `GEMINI.md` apontam para cá).

## Topologia e Pastas Fixas (Não Mover/Renomear)
- `api/` (Express + Prisma + Postgres): `src/main.ts`, `src/config/`, `src/domain/`, `src/http/`, `src/services/`, `src/repositories/`, `src/integrations/`, `src/jobs/triage-worker.ts`, `src/**/*.test.ts`, `prisma/seed.ts`.
- `web/` (React + Vite): `src/`, entrada `src/main.tsx`.
- `blackbox/`: suíte caixa-preta da API (`cd blackbox && npm ci && API_URL=<url> npm test`, usando a URL da API impressa por `./scripts/up.sh`).
- `kit-gates/`: validador oficial dos gates (`bash kit-gates/verificar.sh . "<comando>"`).

## Comandos Atuais
- **Subir ambiente completo** (exige Node `>= 22` e Docker): `./scripts/up.sh`
- **Derrubar ambiente da cópia atual**: `./scripts/down.sh` (opcional `--clean` para remover volume Docker).
- **Rodar todos os gates (`G1`–`G13`)**: `./scripts/gates.sh` (hook `pre-commit` roda `G1`+`G2`)
- **Testar regras próprias (`G11`–`G13`)**: `./scripts/violacao.sh <G11|G12|G13> <aplicar|desfazer>`
- **Instalar sem alterar lockfiles**: `npm ci` em `.`, `api/`, `web/` e `blackbox/`.
- **Testes unitários da API**: `npm test` em `api/`.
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

## Regras de Trabalho
1. **RTK** (quando disponível no ambiente): priorize `rtk` antes do comando bruto em Git/shell; caso contrário, use os comandos padrão.
2. **Ponytail**: menor mudança completa sem alterar comportamento HTTP/visual; preserve validação, isolamento e contratos.
3. **Context7 MCP** (quando disponível no ambiente): consulte a documentação atualizada antes de alterar `eslint.config.mjs`, `.dependency-cruiser.cjs`, `knip.json`, `vitest`, `prisma` ou `vite`.
4. **Incidentes**: erro real de agente gera ajuste dedicado no harness + registro com hash em [docs/incidentes.md](./docs/incidentes.md).

## Detalhes (*Progressive Disclosure*)
- Ambiente e isolamento de worktrees: [docs/ambiente.md](./docs/ambiente.md)
- Camadas e responsabilidades: [docs/arquitetura.md](./docs/arquitetura.md)
- Regras detalhadas dos gates: [docs/regras-gates.md](./docs/regras-gates.md)
- Histórico de incidentes: [docs/incidentes.md](./docs/incidentes.md)
