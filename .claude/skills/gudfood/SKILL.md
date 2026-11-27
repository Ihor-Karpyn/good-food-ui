---
name: gudfood
description: Manage the user's GudFood food ordering through the local planning UI (good-food-ui) and the GudFood MCP — refresh the dish list with photos, pull saved menus («Вибране») and upcoming orders from GudFood, and sync what the user picked in the UI back to GudFood (save/delete favorites with auto-order weekdays, place/update/cancel orders for a date). Use whenever the user says things like «онови страви», «синхронізуй меню», «збережи вибране», «оформи замовлення», «підтягни з GudFood», «що в мене на вівторок», or asks about their GudFood menus/orders/budget.
---

# GudFood: UI ↔ Claude ↔ GudFood MCP

The user picks dishes in a local web UI; **you** do every GudFood action through the GudFood MCP. The UI and you share one file: `data/state.json`.

- Repo root: the folder containing this `.claude/` (e.g. `~/good-food-ui`). Paths below are relative to it.
- UI server: `node server.mjs` → http://127.0.0.1:8765. Check with `curl -s 127.0.0.1:8765/api/state >/dev/null`; if it's down, start it in the background.
- GudFood MCP: tools named `…list_menu`, `…list_favorites`, `…save_favorite`, `…place_order`, etc. (prefix depends on how it is connected — `mcp__gudfood__*` via this repo's `.mcp.json`). If they're missing: run `scripts/mcp-local.sh` in the background and ask the user to run `/mcp` → `gudfood` → Authenticate (they enter their GudFood login + password on the local page). `list_favorites` / `save_favorite` / `include_images` need PRs #16 + #17 of Andr1yK-org/gudfood-mcp (the local `mcp/` checkout on branch `local/all` has both).
- Talk to the user in Ukrainian.

## Rules that matter

- **Anything that writes to GudFood costs real money or schedules real orders.** Every write tool is two-step (preview → `confirm:true` + `confirm_token`). Show the user all previews (what, which day, total), get an explicit «так»/«підтверджую», then confirm. Never confirm on your own.
- **A saved menu («Вибране») with ticked weekdays is auto-ordered by GudFood every such weekday.** Treat saving one like scheduling recurring orders; point out two favorites ticked for the same day (`dayConflicts` in the preview).
- **Order deadline (Europe/Kyiv):** an order for date D can be placed/changed until **07:00 on D−1** (07:00 inclusive, 07:01 is too late). Deliveries Mon–Fri only. So before 07:00 the earliest date is tomorrow, after — the day after tomorrow. Locked orders can't be edited or cancelled — say so and skip them. `list_available_dates` is the final authority.
- Check `get_balance` before placing orders and warn if the total exceeds what's left this week.
- When you write `data/state.json`, write the whole file, keep plans you didn't touch exactly as they were, and set top-level `updatedAt` to the current ISO time — the open page polls every 4 s and reloads when `updatedAt` changes. Never edit it while the user is mid-change without telling them; if a plan is `dirty` and the user didn't ask to sync it, leave it.

## data/state.json

```jsonc
{
  "version": 1,
  "updatedAt": "2026-11-27T11:30:32.464Z",   // bump on every write
  "active": "fav-12345",                       // tab open in the UI
  "plans": [
    {
      "id": "fav-12345",                       // any unique string; use fav-<gudfoodId> / ord-<orderId> when importing
      "name": "Вівторок",                      // favorite: = GudFood title. order: local label only
      "kind": "favorite",                      // "favorite" (weekday auto-order) | "order" (one date)
      "days": ["ВТ"],                          // favorite: ПН ВТ СР ЧТ ПТ СБ НД
      "date": null,                            // order: "YYYY-MM-DD"
      "items": [{ "pid": 3611, "qty": 1, "name": "Оселедець під шубою 250 г" }],
      "gudfood": {                             // null = not in GudFood yet
        "type": "favorite", "id": 12345, "syncedAt": "…",
        "snapshot": { "name": "Вівторок", "days": ["ВТ"], "date": null, "items": [[3611, 1]] }
      },
      "deleted": true                          // optional: user deleted it in the UI → remove it in GudFood, then drop the plan
    }
  ]
}
```

Plan status (what the UI shows):
- **new** — `gudfood` is null → create in GudFood.
- **dirty** — local `{name (favorites only), days, date, items[[pid,qty]]}` ≠ `gudfood.snapshot` → update GudFood.
- **synced** — equal → nothing to do.
- **locked** — kind order, in GudFood, date past the deadline → can't change.
- `deleted: true` + `gudfood.id` → delete/cancel in GudFood, then remove the plan from the file.

After every successful write, set `gudfood = {type, id, syncedAt: now, snapshot: <what GudFood now has>}` for that plan (snapshot in the same shape: `name`, `days`, `date`, `items` as `[[pid, qty]]` sorted by pid).

## «онови страви» — refresh the dish list

1. `list_menu` with `{ "available_only": false, "include_images": true }`.
2. Save the tool result JSON (the object with `items`) to a temp file, then run `node scripts/import-menu.mjs <file>`. It writes `data/dishes.json` (dish `id` = GudFood `pid`) and prints new / removed dishes.
3. Tell the user what's new and what disappeared. If a removed pid is used in any plan in `state.json`, name the plan — the UI shows such lines under «Немає в актуальному меню»; suggest replacements.
4. The page picks up the new list within ~20 s (no reload needed). Grouping garnish variants into one card happens in the UI automatically — nothing to do.

## «підтягни з GudFood» — import what's already in GudFood

1. `list_favorites`, then `get_favorite` for each (it has pids). Upsert plan `fav-<id>`: `kind: favorite`, `name` = title, `days`, `items` (pid, qty, name), `gudfood` with snapshot = the same.
2. `list_order_history` (page 1). For each order with `canEdit` (still before the deadline): `get_order {order_id, verbose:true}` for pids → upsert plan `ord-<orderId>`: `kind: order`, `date`, `name` like «Замовлення <date>», items, `gudfood {type:"order", id, snapshot}`.
3. If a plan already exists and is `dirty`, don't overwrite it — ask.
4. Write `state.json` (bump `updatedAt`), summarise.

## «синхронізуй меню» — push the UI to GudFood

Read `data/state.json`, compute the status of every plan, list what will happen (skip `synced`; report `locked`). Then for each, run the **preview** call, collect all previews, show them together and ask for one confirmation. Then confirm one by one, updating `state.json` after each success.

**Favorites**
- new → `save_favorite {title: name, days, lines:[{pid,qty}…]}` → after confirm, result has `favoriteId`; set `plan.gudfood`. You may rename the plan id to `fav-<favoriteId>` (also update `active` if it pointed to it).
- dirty → `save_favorite {favorite_id, title: name, days, lines:[…all items…], replace_lines: true}`.
- deleted → `delete_favorite {favorite_id}` → remove the plan.

**Orders** (check the deadline first; if the date is no longer allowed, tell the user and skip)
- new →
  1. `view_cart`; if it isn't empty, ask before `clear_cart` (the user may have something there).
  2. `add_to_cart {pid, qty}` per item.
  3. `list_available_dates` → the plan's date must be in it.
  4. `get_balance`, then `place_order {date}` preview.
  5. After confirm, `list_order_history` → the order for that date (newest, `canEdit`) → its id → set `plan.gudfood {type:"order", id, snapshot}`, plan id → `ord-<id>`.
- dirty, same date → `update_order {order_id, lines}` with absolute qty for every pid in the plan **and** `qty:0` for pids that were in the snapshot but are gone. If that would empty the order, use `cancel_order` instead (ask).
- dirty, date changed → GudFood can't move an order: explain, and with the user's OK `cancel_order` the old one + place a new one as above.
- deleted → `cancel_order {order_id}` → remove the plan.

On errors: `TOKEN_EXPIRED` / `*_CONFLICT` → re-run the preview; `*_REJECTED` → GudFood didn't apply it, show `errorHint`, leave the plan dirty; `ORDER_NOT_EDITABLE` / `ORDER_NOT_CANCELLABLE` → past the deadline.

## Other requests

- «що в мене на вівторок / цього тижня» → read `state.json` (+ `list_order_history` if they mean real orders).
- «скільки лишилось» → `get_balance`.
- «додай X у вівторок» → edit `state.json` (find the pid in `data/dishes.json` by name, prefer the garnish they asked for), bump `updatedAt`, then offer to sync.
