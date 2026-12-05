# Registro de Incidentes do Harness

Erros reais observados durante a construção do harness do Balcão, a mudança mecânica aplicada para impedir a repetição e o commit correspondente no histórico.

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

## Incidente 2 — Falso positivo em `G8` (`web/src/api/`) e omissão de arquivo morto no parser do Knip (`G10`)

- **Data / Agente**: 2026-12-05 / Gemini
- **Sintoma**: Na primeira execução do `./scripts/gates.sh`, a glob `**/api/**` em `no-restricted-imports` bloqueou falsamente `web/src/components/Layout.tsx` e páginas do front que importam o cliente local `../api/*`; em paralelo, `api/src/utils/legacy-sla.ts` não apareceu na lista de `G10` porque o JSON do Knip separa arquivos sem uso em `report.files` (nível raiz) fora de `report.issues`.
- **Causa raiz**: Padrão glob ambíguo na regra do ESLint e suposição não verificada sobre o esquema JSON do Knip.
- **Mudança no harness**: Remoção da glob ambígua em [eslint.config.mjs](../eslint.config.mjs), resolução exata de caminhos relativos e leitura de `report.files` e `enumMembers` em [scripts/gates.mjs](../scripts/gates.mjs).
- **Commit**: `13f1bf3` (`git show --stat 13f1bf3`)
- **Como verificar**: `./scripts/gates.sh` e `bash kit-gates/verificar.sh . "./scripts/gates.sh" G8` / `G10`.

---

## Incidente 3 — Cache do Vitest 5 (`api/.vitest/`) sujando a árvore Git e travando `kit-gates`

- **Data / Agente**: 2026-12-05 / Gemini
- **Sintoma**: Após rodar o gate `G3` (`vitest run --reporter=json`), o diretório `api/.vitest/json/output.json` ficou como arquivo não rastreado (`?? api/.vitest/`), fazendo `bash kit-gates/verificar.sh` recusar a execução por `git status` sujo.
- **Causa raiz**: O Vitest 5 grava artefatos/cache em `.vitest/` por padrão e o `.gitignore` legado não ignorava essa pasta.
- **Mudança no harness**: Adicionado `.vitest` ao [.gitignore](../.gitignore).
- **Commit**: `f1e6779` (`git show --stat f1e6779`)
- **Como verificar**: rodar `./scripts/gates.sh` seguido de `git status --porcelain` (saída vazia).

---

## Incidente 4 — Vitest 5 `--reporter=json` gravando em arquivo em vez de `stdout` (`G3` sem arquivo no `kit-gates`)

- **Data / Agente**: 2026-12-05 / Gemini
- **Sintoma**: Na execução pré-refatoração do `kit-gates/verificar.sh`, `[6/19] G03-teste-falhando` retornou `sem o arquivo` porque `scripts/gates.mjs` lia JSON de `stdout`, enquanto o Vitest 5 gravava o relatório em `api/.vitest/json/output.json`, caindo no fallback genérico `G3 api/package.json (erro-de-ferramenta)`.
- **Causa raiz**: Mudança de comportamento do `--reporter=json` no Vitest 5 quando `--outputFile` não é informado.
- **Mudança no harness**: Atualizado `checkG3()` em [scripts/gates.mjs](../scripts/gates.mjs) para passar `--outputFile=<arquivo-temporario-em-os.tmpdir()>` e remover o arquivo no `finally`.
- **Commit**: `c4ea88c` (`git show --stat c4ea88c`)
- **Como verificar**: `bash kit-gates/verificar.sh . "./scripts/gates.sh" G3` retorna `barrada`.
