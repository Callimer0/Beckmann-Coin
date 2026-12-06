/* =====================================================================
   BECKMANN-COIN · Lokaler Server (ohne Internet, nur Node.js nötig)
   Start:   MASTER_KEY=deinGeheimnis node lokaler-server.mjs   (ohne Key startet er nicht)
   Dann im Schul-WLAN:  http://<IP-dieses-Rechners>:8080
   Speichert alles in daten.json neben dieser Datei.
   ===================================================================== */
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './public/core.js';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const DIR = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(DIR, 'public');
const DATA = join(DIR, 'daten.json');
const PORT = +process.env.PORT || 8080;
const MASTER_KEY = process.env.MASTER_KEY;
if (!MASTER_KEY || MASTER_KEY.length < 8) {
  console.error('\n  Bitte einen eigenen Master-Key (mind. 8 Zeichen) setzen, z. B.:\n    MASTER_KEY=MeinGeheimerKey node lokaler-server.mjs\n');
  process.exit(1);
}

/* Speicher im Arbeitsspeicher, alle 2 s auf die Festplatte */
const db = existsSync(DATA) ? JSON.parse(readFileSync(DATA, 'utf8')) : {};
let dirty = false;
setInterval(() => { if (dirty) { dirty = false; writeFile(DATA, JSON.stringify(db)).catch(console.error); } }, 2000);
const clone = v => v == null ? null : JSON.parse(JSON.stringify(v));
const store = {
  get: async k => clone(db[k] ?? null),
  set: async (k, v) => { db[k] = clone(v); dirty = true; },
  del: async k => { delete db[k]; dirty = true; },
  list: async p => Object.keys(db).filter(k => k.startsWith(p)),
  // Node arbeitet eine Anfrage nach der anderen ab -> Lesen+Schreiben ist hier automatisch sicher
  update: async (k, fn) => { const r = fn(clone(db[k] ?? null)); if (r.value !== undefined) { db[k] = clone(r.value); dirty = true; } return r.result; }
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) {
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 300000) break; }
    let json = {}; try { json = body ? JSON.parse(body) : {}; } catch {}
    try {
      const out = await handle(url.pathname.slice(5), json, store, { masterKey: MASTER_KEY });
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(e.status || 500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: e.message }));
    }
    return;
  }
  const file = join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname.replace(/\.\./g, ''));
  try { const data = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(data); }
  catch { res.writeHead(404).end('Nicht gefunden'); }
}).listen(PORT, () => {
  console.log('\n  Beckmann-Coin läuft!  (Master-Key aus MASTER_KEY gesetzt)\n');
  console.log('  Auf diesem Rechner:  http://localhost:' + PORT);
  for (const list of Object.values(networkInterfaces())) for (const n of list || [])
    if (n.family === 'IPv4' && !n.internal) console.log('  Im Netzwerk:         http://' + n.address + ':' + PORT);
  console.log('');
});
