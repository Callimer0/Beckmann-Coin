/* =====================================================================
   BECKMANN-COIN · Netlify-Funktion
   Alle Anfragen an /api/... landen hier. Die eigentliche Logik steht in
   public/core.js (dieselbe Datei, die auch der Browser benutzt).
   Gespeichert wird in "Netlify Blobs" (ein einfacher Schlüssel-Wert-Speicher).
   ===================================================================== */
import { getStore } from '@netlify/blobs';
import { webcrypto } from 'node:crypto';
import { handle } from '../../public/core.js';

// core.js braucht crypto.getRandomValues (für Konto-Schlüssel). Ältere Node-Versionen haben es nicht global.
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Speicher-Adapter: übersetzt get/set/update auf Netlify Blobs.
   update() nutzt "ETags": Der Server schreibt nur, wenn sich das Dokument
   seit dem Lesen nicht verändert hat. Sonst: neu lesen, nochmal versuchen.
   So überschreiben sich zwei gleichzeitige Wetten nicht gegenseitig. */
function blobStore() {
  const s = getStore({ name: 'beckmann-coin', consistency: 'strong' });
  return {
    get: k => s.get(k, { type: 'json' }),
    set: (k, v) => s.setJSON(k, v),
    del: k => s.delete(k),
    list: async prefix => (await s.list({ prefix })).blobs.map(b => b.key),
    async update(k, fn) {
      for (let i = 0; i < 10; i++) {
        const cur = await s.getWithMetadata(k, { type: 'json' });
        const { value, result } = fn(cur ? cur.data : null);
        if (value === undefined) return result;
        const res = await s.setJSON(k, value, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
        if (res && res.modified === false) { await sleep(20 + Math.random() * 60); continue; }
        return result;
      }
      const e = new Error('Gerade ist sehr viel los – bitte nochmal versuchen.'); e.status = 503; throw e;
    }
  };
}

export default async (req) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/?/, '');
  let body = {};
  if (req.method === 'POST') body = await req.json().catch(() => ({}));
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  try {
    const out = await handle(route, body, blobStore(), {
      masterKey: process.env.MASTER_KEY || (globalThis.Netlify && Netlify.env.get('MASTER_KEY'))
    });
    // Den öffentlichen Stand darf das CDN 1 Sekunde zwischenspeichern:
    // 100 Handys = trotzdem nur ~1 Funktionsaufruf pro Sekunde.
    if (route === 'state' && req.method === 'GET') headers['netlify-cdn-cache-control'] = 'public, s-maxage=1, stale-while-revalidate=2';
    return new Response(JSON.stringify(out), { headers });
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error(e);
    return new Response(JSON.stringify({ error: e.message || 'Serverfehler' }), { status, headers });
  }
};

export const config = { path: '/api/*' };
