# good-food-ui

A local planner for [GudFood](https://orders.gudfood.com.ua) corporate meals, driven together with Claude Code.

- Browse the whole menu with photos; the same dish with different garnishes is one card with garnish chips.
- Compose **saved menus** («Вибране») with weekdays — GudFood auto-orders them on those days — and **one-off orders** for a date (respecting the 07:00-the-day-before deadline, Mon–Fri).
- See totals and calories, copy a menu as text.
- Ask Claude «синхронізуй меню» and it pushes everything to GudFood via the GudFood MCP (with a preview + your confirmation for every write); «онови страви» refreshes the dish list.

## Run

```sh
node server.mjs                 # UI → http://127.0.0.1:8765
```

GudFood MCP (needed for Claude to talk to GudFood):

```sh
git clone https://github.com/Andr1yK-org/gudfood-mcp.git mcp   # private repo; needs access
scripts/mcp-local.sh            # → http://127.0.0.1:8080/mcp
```

Then in Claude Code (in this folder): `/mcp` → `gudfood` → Authenticate, and log in with your GudFood login and password on the local page. The password is stored encrypted under `~/.config/gudfood-mcp/` on your machine. Saved-menu tools and photos need gudfood-mcp PRs #16 and #17 until they are merged.

## Files

| Path | What |
|---|---|
| `server.mjs` | static server + `/api/dishes`, `/api/state` (127.0.0.1 only) |
| `public/index.html` | the UI |
| `data/dishes.json` | dish catalogue (`id` = GudFood pid) |
| `data/state.json` | your menus and orders — local only, gitignored |
| `scripts/import-menu.mjs` | MCP `list_menu` output → `data/dishes.json` |
| `scripts/mcp-local.sh` | run the MCP locally |
| `.claude/skills/gudfood/` | instructions Claude follows for refresh / sync |
