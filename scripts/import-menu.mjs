#!/usr/bin/env node
// Convert the GudFood MCP `list_menu` output into data/dishes.json for the UI.
//
//   node scripts/import-menu.mjs <list_menu.json> [data/dishes.json]
//
// Input: the JSON returned by list_menu({available_only:false, include_images:true})
// (or verbose:true) — either {items:[...]} or a bare array of items.
// Dish id = GudFood pid, so data/state.json (saved menus, orders) survives refreshes.
import fs from 'node:fs';
import path from 'node:path';

const CATEGORY = {
  'salati': 'Салати', 'sendvichi': 'Сендвічі', 'supi': 'Супи',
  'deserti': 'Десерти', 'osnovna-strava': 'Основна страва', 'garnir': 'Гарнір',
};

const [src, out = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'dishes.json')] = process.argv.slice(2);
if (!src) { console.error('usage: import-menu.mjs <list_menu.json> [out]'); process.exit(1); }

const raw = JSON.parse(fs.readFileSync(src, 'utf8'));
const items = Array.isArray(raw) ? raw : raw.items ?? raw.structuredContent?.items;
if (!Array.isArray(items) || !items.length) { console.error('no items in input'); process.exit(1); }

const dishes = items.map((it) => {
  const kcal = it.kcal ?? it.nutrition?.kcal ?? null;
  return {
    id: it.pid,
    pid: it.pid,
    category: CATEGORY[it.category] ?? it.category,
    category_slug: it.category,
    name: it.name,
    price: it.priceUah,
    currency: 'UAH',
    image: it.imageUrl ?? null,
    image_thumb: it.thumbUrl ?? it.imageUrl ?? null,
    kcal,
    ...(it.available === false ? { available: false } : {}),
  };
});

const missingPhotos = dishes.filter((d) => !d.image).length;
const prev = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { dishes: [] };
const prevIds = new Set((prev.dishes ?? prev).map((d) => d.id));
const added = dishes.filter((d) => !prevIds.has(d.id));
const removed = (prev.dishes ?? prev).filter((d) => !dishes.some((x) => x.id === d.id));

fs.writeFileSync(out, JSON.stringify({ updatedAt: new Date().toISOString(), dishes }, null, 1));
console.log(`wrote ${dishes.length} dishes to ${out} (${missingPhotos} without photo)`);
console.log(`new: ${added.length}${added.length ? ' — ' + added.slice(0, 15).map((d) => d.name).join('; ') : ''}`);
console.log(`gone: ${removed.length}${removed.length ? ' — ' + removed.slice(0, 15).map((d) => d.name).join('; ') : ''}`);
