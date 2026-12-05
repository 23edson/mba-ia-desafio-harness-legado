#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Erro: Node.js >= 22 obrigatorio." >&2
  exit 1
fi

if ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"; then
  echo "Erro: Node.js >= 22 obrigatorio (encontrado $(node -v))." >&2
  exit 1
fi

for dir in "." "api" "web"; do
  if [ ! -d "$ROOT_DIR/$dir/node_modules" ]; then
    echo "Dependencias ausentes em $dir/. Rode ./scripts/up.sh ou npm ci." >&2
    exit 1
  fi
done

exec node "$ROOT_DIR/scripts/gates.mjs" "$@"
