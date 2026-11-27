# good-food-ui

Local web UI for planning GudFood (orders.gudfood.com.ua) meals: browse dishes with photos (garnish variants merged into one card), compose saved menus («Вибране», auto-ordered on chosen weekdays) and one-off orders for a date. Claude does all GudFood actions through the GudFood MCP.

**For any GudFood request («онови страви», «синхронізуй меню», orders, favorites) use the `gudfood` skill** (`.claude/skills/gudfood/SKILL.md`) — it has the procedures, the `data/state.json` format and the safety rules (two-step confirmations, 07:00 deadline).

## Layout

- `server.mjs` — zero-dependency Node server on 127.0.0.1:8765: serves `public/`, `GET /api/dishes`, `GET|PUT /api/state`.
- `public/index.html` — the whole UI (vanilla JS, no build). Groups dishes into cards by stripping the garnish suffix from names; plan panel on the right.
- `data/dishes.json` — dish catalogue, `id` = GudFood `pid`. Regenerate with `scripts/import-menu.mjs` from `list_menu` output. Committed.
- `data/state.json` — the user's plans (favorites/orders) and their GudFood sync snapshots. Personal, **gitignored**; the page and Claude both write it (bump `updatedAt`).
- `scripts/mcp-local.sh` — runs the GudFood MCP from `mcp/` on 127.0.0.1:8080 (`.mcp.json` points Claude Code at it).
- `mcp/` — checkout of the private repo Andr1yK-org/gudfood-mcp (branch `local/all` = upstream + PR #16 photos + PR #17 favorites). **Gitignored — never commit it here; this repo is public.**

## Conventions

- UI text and messages to the user: Ukrainian.
- Desktop-only UI; don't spend effort on mobile layouts.
- Don't commit anything personal (state, balances, order history, fixtures from the user's account).
