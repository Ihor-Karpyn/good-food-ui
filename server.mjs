#!/usr/bin/env node
// Local UI server for planning GudFood menus. No dependencies.
//
//   node server.mjs            → http://127.0.0.1:8765
//   PORT=9000 node server.mjs
//
// Serves public/ and a tiny JSON API backed by files in data/:
//   GET  /api/dishes  → data/dishes.json   (written by scripts/import-menu.mjs)
//   GET  /api/state   → data/state.json    (saved menus + orders; Claude reads/writes it too)
//   PUT  /api/state   ← full state from the page (previous version kept as state.prev.json)
// Binds to 127.0.0.1 only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const DATA = path.join(ROOT, 'data');
const PUB = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 8765;
const STATE = path.join(DATA, 'state.json');
const DISHES = path.join(DATA, 'dishes.json');
const EMPTY_STATE = { version: 1, updatedAt: null, active: null, plans: [] };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}
const readJson = (file, fallback) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
};
function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function validState(s) {
  return s && typeof s === 'object' && Array.isArray(s.plans) && s.plans.every((p) =>
    p && typeof p.id === 'string' && typeof p.name === 'string' && ['favorite', 'order'].includes(p.kind) &&
    Array.isArray(p.items) && p.items.every((i) => i && Number.isInteger(i.pid) && Number.isInteger(i.qty) && i.qty > 0));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/dishes' && req.method === 'GET') {
      if (!fs.existsSync(DISHES)) return send(res, 404, JSON.stringify({ error: 'data/dishes.json missing — ask Claude to refresh the menu' }));
      return send(res, 200, fs.readFileSync(DISHES));
    }
    if (url.pathname === '/api/state' && req.method === 'GET') {
      return send(res, 200, JSON.stringify(readJson(STATE, EMPTY_STATE)));
    }
    if (url.pathname === '/api/state' && req.method === 'PUT') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 5e6) req.destroy(); });
      req.on('end', () => {
        let s;
        try { s = JSON.parse(body); } catch { return send(res, 400, JSON.stringify({ error: 'invalid JSON' })); }
        if (!validState(s)) return send(res, 400, JSON.stringify({ error: 'invalid state shape' }));
        s.updatedAt = new Date().toISOString();
        if (fs.existsSync(STATE)) fs.copyFileSync(STATE, path.join(DATA, 'state.prev.json'));
        writeAtomic(STATE, JSON.stringify(s, null, 1));
        send(res, 200, JSON.stringify({ ok: true, updatedAt: s.updatedAt }));
      });
      return;
    }
    if (req.method !== 'GET') return send(res, 405, '{}');
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.join(PUB, rel);
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'not found', 'text/plain');
    send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream');
  } catch (e) {
    send(res, 500, JSON.stringify({ error: String(e && e.message || e) }));
  }
});

server.listen(PORT, '127.0.0.1', () => console.log(`GudFood UI → http://127.0.0.1:${PORT}`));
