# Regras dos Gates (`G1`–`G13`)

Especificação das 10 invariantes obrigatórias (`G1`–`G10`) e das 3 regras próprias (`G11`–`G13`) que protegem o Balcão.

## Regras Obrigatórias (`G1`–`G10`)

| ID | Regra | Ferramenta |
|---|---|---|
| `G1` | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| `G2` | Lint sem erro nem warning em `api/` (`src`, `prisma`, `test`) e `web/src/` (inclui variável/import sem uso e `any` explícito) | ESLint (`--max-warnings=0`) |
| `G3` | Testes unitários da API (`api/src/**/*.test.ts`) passam sem banco | Vitest |
| `G4` | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | Dependency Cruiser + checagem de imports dinâmicos/`require` |
| `G5` | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint (`no-restricted-syntax` / `no-restricted-properties`) |
| `G6` | `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (inclui `import type`) | Dependency Cruiser (`tsPreCompilationDeps: true`) + ESLint |
| `G7` | Pacote `openai` só importado em `api/src/integrations/` | Dependency Cruiser + checagem de imports |
| `G8` | `web/` não importa arquivos de `api/` (inclui `import type`) | Dependency Cruiser (`tsPreCompilationDeps: true`) + ESLint |
| `G9` | Zero import circular em `api/src/` e `web/src/` | Dependency Cruiser |
| `G10` | Zero arquivo sem uso, export sem uso (inclui tipo) ou dependência declarada sem uso em `api/` e `web/` | Knip (`*.test.ts` tratados como entrada) |

## Regras Próprias (`G11`–`G13`)

### `G11` — Meta-integridade dos Gates e Zero Supressões
- **Motivação**: agentes tendem a silenciar avisos com `eslint-disable` ou `@ts-ignore`/`@ts-expect-error`/`@ts-nocheck` ou excluir pastas nas configurações das ferramentas, burlando os gates sem corrigir a causa raiz.
- **Regra**: proibido qualquer comentário de supressão em `api/{src,prisma,test}/` e `web/src/`; proibido relaxar `strict: true` nos `tsconfig` ou ignorar/enfraquecer regras em ESLint, Knip e Dependency Cruiser (salvo exceções literais de regra, como `config/` na `G5` e `integrations/` na `G7`).

### `G12` — Proibição de Endereços, Portas e Caminhos Fixos fora de `config/`
- **Motivação**: no Balcão legado, `localhost:4000`, `localhost:5173` (CORS/Vite), `localhost:5432` e `/tmp/balcao` estavam espalhados no código, impedindo duas worktrees simultâneas de rodarem isoladas.
- **Regra**: literais de endereço/porta/caminho fixo (`localhost:4000`, `localhost:5173`, `localhost:5432`, `127.0.0.1`, `/tmp/balcao`) são proibidos em `api/src/` e `web/src/`, **exceto** em `api/src/config/` e `web/src/config/` (onde os defaults ficam centralizados).

### `G13` — Integridade do `AGENTS.md` (Documentação que Não Mente)
- **Motivação**: o `CLAUDE.md` legado citava pastas e comandos inexistentes, induzindo agentes ao erro desde o início da sessão.
- **Regra**: `AGENTS.md` deve ter no máximo **60 linhas** e todos os caminhos de arquivos/pastas/scripts referenciados nele precisam existir no repositório.

## Como Verificar
- Rodar todos os gates (`G1`–`G13`): `./scripts/gates.sh`
- Kit oficial contra o comando de gates: `bash kit-gates/verificar.sh . "./scripts/gates.sh"`
- Aplicar/desfazer violação das regras próprias: `./scripts/violacao.sh <G11|G12|G13> <aplicar|desfazer>`
- Busca manual de supressões: `git grep -n -E "eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck" -- api/src web/src`
