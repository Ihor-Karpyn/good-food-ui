#!/usr/bin/env bash
# Run the GudFood MCP server locally (from ./mcp, a clone of Andr1yK-org/gudfood-mcp).
# Your GudFood password is entered once in the local OAuth page and stays on this machine
# (encrypted with a key kept in ~/.config/gudfood-mcp/kms.key).
#
#   scripts/mcp-local.sh        → http://127.0.0.1:8080/mcp
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MCP="$ROOT/mcp"
CONF="$HOME/.config/gudfood-mcp"
PORT="${PORT:-8080}"

[ -d "$MCP" ] || { echo "No ./mcp — clone it: git clone https://github.com/Andr1yK-org/gudfood-mcp.git mcp" >&2; exit 1; }
mkdir -p "$CONF/data" && chmod 700 "$CONF"
[ -f "$CONF/kms.key" ] || { openssl rand -base64 32 > "$CONF/kms.key"; chmod 600 "$CONF/kms.key"; }

cd "$MCP"
[ -d node_modules ] || npm ci --no-audit --no-fund
npm run build >/dev/null

export MCP_USER_KMS_KEY="$(cat "$CONF/kms.key")"
export MCP_OAUTH_ISSUER_URL="http://127.0.0.1:$PORT"
export MCP_DATA_DIR="$CONF/data"
export PORT
exec node dist/server.js
