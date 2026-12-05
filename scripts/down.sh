#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Erro: Node.js >= 22 obrigatorio (nao encontrado no PATH)." >&2
  exit 1
fi

exec node "$ROOT_DIR/scripts/lib/runtime.mjs" down
