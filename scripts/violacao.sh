#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
REGRA="${1:-}"
ACAO="${2:-}"

usage() {
  echo "Uso: ./scripts/violacao.sh <G11|G12|G13> <aplicar|desfazer>" >&2
  exit 2
}

[ -n "$REGRA" ] && [ -n "$ACAO" ] || usage

case "$REGRA:$ACAO" in
  G11:aplicar)
    cp "$ROOT_DIR/docs/regras-proprias/G11-supressao.modelo" "$ROOT_DIR/api/src/services/violacao-g11.ts"
    ;;
  G11:desfazer)
    rm -f "$ROOT_DIR/api/src/services/violacao-g11.ts"
    ;;
  G12:aplicar)
    cp "$ROOT_DIR/docs/regras-proprias/G12-endereco-fixo.modelo" "$ROOT_DIR/api/src/services/violacao-g12.ts"
    ;;
  G12:desfazer)
    rm -f "$ROOT_DIR/api/src/services/violacao-g12.ts"
    ;;
  G13:aplicar)
    if ! grep -q "violacao-g13" "$ROOT_DIR/AGENTS.md"; then
      cat "$ROOT_DIR/docs/regras-proprias/G13-agents-invalido.modelo" >> "$ROOT_DIR/AGENTS.md"
    fi
    ;;
  G13:desfazer)
    grep -v "violacao-g13" "$ROOT_DIR/AGENTS.md" > "$ROOT_DIR/AGENTS.md.tmp"
    mv "$ROOT_DIR/AGENTS.md.tmp" "$ROOT_DIR/AGENTS.md"
    ;;
  *)
    usage
    ;;
esac
