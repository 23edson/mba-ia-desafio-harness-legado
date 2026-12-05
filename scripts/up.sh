#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Erro: Node.js >= 22 obrigatorio (nao encontrado no PATH)." >&2
  exit 1
fi

if ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"; then
  echo "Erro: Node.js >= 22 obrigatorio (encontrado $(node -v))." >&2
  exit 1
fi

git -C "$ROOT_DIR" config core.hooksPath .githooks
exec node "$ROOT_DIR/scripts/lib/runtime.mjs" up
