# Registro de Incidentes do Harness

Erros reais observados durante a construção e auditoria do harness do Balcão, a mudança mecânica aplicada para impedir a repetição e o commit correspondente no histórico.

---

## Incidente 1 — Dependência implícita de Node `< 22`, `npm install` em lockfiles e colisão de portas/seed

- **Data / Agente**: 2026-12-05 / Gemini
- **Sintoma**:
  1. Ao rodar `npm install`, `api/package-lock.json` e `web/package-lock.json` foram modificados (`"peer": true`).
  2. Em shell não-interativo com Node `v21.7.3` no `PATH`, `vitest run` falhou na inicialização por ausência de `@rolldown/binding-wasm32-wasi`.
  3. Subir duas cópias disputava `5432`/`4000`/`5173`, `CORS` (`http://localhost:5173`), `/tmp/balcao/uploads`, e a 2ª execução da seed quebrava com `P2002` (`Unique constraint failed`).
- **Causa raiz**: Ausência de guarda de versão do Node, uso de `npm install` em vez de `npm ci`, endereços/portas fixos fora de `config/` e seed não idempotente.
- **Mudança no harness**: Criação de [scripts/up.sh](../scripts/up.sh), [scripts/down.sh](../scripts/down.sh) e [scripts/lib/runtime.mjs](../scripts/lib/runtime.mjs) validando `Node.js >= 22`, instalando com `npm ci`, alocando portas/DB/uploads isolados por cópia via `net.createServer()` e lock atômico, seed com `upsert` + criação condicional de chamados, e atualização do [AGENTS.md](../AGENTS.md).
- **Commit**: `905106a` (`git show --stat 905106a`)
- **Como verificar**: `./scripts/up.sh` duas vezes seguidas e em duas worktrees simultâneas; com Node `< 22` no `PATH`, `./scripts/up.sh` falha com mensagem explícita.

---

## Incidente 2 — Cache do Vitest 5 (`api/.vitest/`) sujando a árvore Git e travando `kit-gates`

- **Data / Agente**: 2026-12-05 / Gemini
- **Sintoma**: Após rodar o gate `G3` (`vitest run --reporter=json`), o diretório `api/.vitest/json/output.json` ficou como arquivo não rastreado (`?? api/.vitest/`), fazendo `bash kit-gates/verificar.sh` recusar a execução por `git status` sujo.
- **Causa raiz**: O Vitest 5 grava artefatos/cache em `.vitest/` por padrão e o `.gitignore` legado não ignorava essa pasta.
- **Mudança no harness**: Adicionado `.vitest` ao [.gitignore](../.gitignore).
- **Commit**: `f1e6779` (`git show --stat f1e6779`)
- **Como verificar**: rodar `./scripts/gates.sh` seguido de `git status --porcelain` (saída vazia).

---

## Incidente 3 — Vitest 5 `--reporter=json` gravando em arquivo em vez de `stdout` (`G3` sem arquivo no `kit-gates`)

- **Data / Agente**: 2026-12-05 / Gemini
- **Sintoma**: Na execução pré-refatoração do `kit-gates/verificar.sh`, `[6/19] G03-teste-falhando` retornou `sem o arquivo` porque `scripts/gates.mjs` lia JSON de `stdout`, enquanto o Vitest 5 gravava o relatório em `api/.vitest/json/output.json`, caindo no fallback genérico `G3 api/package.json (erro-de-ferramenta)`.
- **Causa raiz**: Mudança de comportamento do `--reporter=json` no Vitest 5 quando `--outputFile` não é informado.
- **Mudança no harness**: Atualizado `checkG3()` em [scripts/gates.mjs](../scripts/gates.mjs) para passar `--outputFile=<arquivo-temporario-em-os.tmpdir()>` e remover o arquivo no `finally`.
- **Commit**: `c4ea88c` (`git show --stat c4ea88c`)
- **Como verificar**: `bash kit-gates/verificar.sh . "./scripts/gates.sh" G3` retorna `barrada`.

---

## Incidente 4 — Brechas estruturais nos gates (`G4`/`G6` sobrescritas por `G7`, `prisma/`/`test/` fora do ESLint e bypasses na `G5`/`G11`)

- **Data / Agente**: 2026-12-08 / Gemini (remediação pós-auditoria independente)
- **Sintoma**:
  1. Em [eslint.config.mjs](../eslint.config.mjs), o bloco `G7` sobrescrevia `no-restricted-imports` de `G4` e `G6`, deixando o `eslint` direto (e o hook `pre-commit`) cegos para imports proibidos em `api/src/http/` e `api/src/services/`, além de [scripts/gates.mjs](../scripts/gates.mjs) classificar violações pelo prefixo do caminho e reportar falsamente `G6` quando um serviço importava `openai/index`.
  2. `api/prisma/` e `api/test/` eram checados pelo `tsc`, mas ficavam fora do ESLint (`G2` e `.githooks/pre-commit`) e da varredura `G11`.
  3. Variantes adversariais de `G5` (`const p = process`, `globalThis.process['env']` e `import { env } from 'node:process'`) não disparavam `G5`.
  4. `checkG11()` inspecionava apenas o primeiro bloco `ignores` do ESLint e ignorava chaves raiz do `knip.json`; `.githooks/pre-commit` e `scripts/down.sh` não bloqueavam Node `< 22`; e [G11-supressao.modelo](../docs/regras-proprias/G11-supressao.modelo) suprimia `_suprimido` gerando warning extra em `G2`.
- **Causa raiz**: Sobrescrita implícita de regras na flat config do ESLint, lista de diretórios incompleta entre `tsconfig` e ESLint, seletores AST estreitos para `process` e auditoria `G11` baseada em regex parcial.
- **Mudança no harness**: Consolidados os padrões de `no-restricted-imports` sem sobrescrita e ampliados os seletores de `G5` em [eslint.config.mjs](../eslint.config.mjs); classificador por tag `\b(G\d+):`, inclusão de `api/prisma` e `api/test` em `G2`/`G11` e auditoria estruturada de `eslint.config.mjs`, `knip.json` e `.dependency-cruiser.cjs` em [scripts/gates.mjs](../scripts/gates.mjs); guarda Node `>= 22` e lint expandido em [.githooks/pre-commit](../.githooks/pre-commit) e [scripts/down.sh](../scripts/down.sh); suporte opcional a `--clean` em [scripts/lib/runtime.mjs](../scripts/lib/runtime.mjs); e modelo limpo em [G11-supressao.modelo](../docs/regras-proprias/G11-supressao.modelo).
- **Commit**: `08edc12` (`git show --stat 08edc12`)
- **Como verificar**: `./scripts/gates.sh`, `./scripts/violacao.sh G11 aplicar && ./scripts/gates.sh` (apenas `G10` e `G11`), `./.githooks/pre-commit` com Node `< 22`, e testes diretos de `eslint` em `api/src/services/`, `api/src/http/` e `api/prisma/`.

---

## Incidente 5 — Documentação de comandos no `AGENTS.md` com placeholder incompleto e referência a ferramentas locais

- **Data / Agente**: 2026-12-08 / Gemini (remediação pós-auditoria independente)
- **Sintoma**: O [AGENTS.md](../AGENTS.md) citava `API_URL=<url> npm test` sem indicar `cd blackbox` nem a origem de `<url>`, prescrevia `rtk`/`Context7 MCP` como se estivessem disponíveis em toda máquina de avaliação, e o [README.md](../README.md) citava `COMPOSE_PROJECT_NAME=balcao_<id>` em vez da flag `-p` usada por `runtime.mjs`.
- **Causa raiz**: Presunção de contexto local da sessão no guia raiz destinado a qualquer agente/avaliador.
- **Mudança no harness**: Explicação explícita de `cd blackbox && API_URL=<url> npm test` (com origem no `./scripts/up.sh`) e qualificação condicional de `rtk`/`Context7 MCP` no [AGENTS.md](../AGENTS.md), além de correções de precisão e ortografia no [README.md](../README.md), [docs/regras-gates.md](../docs/regras-gates.md) e [docs/ambiente.md](../docs/ambiente.md).
- **Commit**: `9427e71` (`git show --stat 9427e71`)
- **Como verificar**: `wc -l AGENTS.md` (`<= 60`), `./scripts/gates.sh` (`G13`) e `git show --stat 9427e71`.

### Incidente 6 — Brechas nos gates estáticos (`/* eslint */`, `.mts/.cts/.js/.jsx`, barrel `http`, `G7`/`G8` parciais), startup sem Docker e docs da suíte `blackbox/`
- **Descoberta**: revisão conjunta (`RELATORIO_UNIFICADO.md`) apontou que diretivas inline `/* eslint ... */`, arquivos `.mts`/`.cts`/`.js`/`.jsx`, `import '../http'` sem `/index`, imports de `openai` em `api/prisma/`/`api/test/`, `import '...'` sem `from` na raiz de `web/` e ausência de `docker info` antes de `stopTrackedProcesses()` escapavam do harness, além de instruções sem `npm ci` para `blackbox/` e nota sobre `G10` no `violacao.sh`.
- **Correção estrutural (commit `f359840`)**: bloqueio de `/* eslint\b` em `G11`, expansão de extensões `{ts,tsx,mts,cts,js,jsx}` em `eslint.config.mjs`, `knip.json` e `scripts/gates.mjs`, inclusão de `'**/http'` em `g6Patterns`, cobertura de `G7` em `api/prisma/` e `api/test/` e de `G8` na raiz de `web/` (incluindo side-effect `import '...'`), checagem prévia de `docker info` com cleanup em `SIGINT`/`SIGTERM` em `scripts/lib/runtime.mjs`, e atualização de `AGENTS.md`, `docs/arquitetura.md` e `README.md`.
