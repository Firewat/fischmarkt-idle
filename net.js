/* Fischmarkt Idle – Raum und Live-Rangliste über die REST-Schnittstelle der Firebase Realtime Database (ohne SDK, ohne Login).
   Gespeichert werden je Raum nur Startzeit, Spitzname, Punkte, Tonnenanteil und Zeitpunkt. */
(() => {
'use strict';
const q = new URLSearchParams(location.search), local = ['localhost', '127.0.0.1'].includes(location.hostname);
const emu = local && q.has('emu'), base = emu ? 'http://127.0.0.1:9000' : String(window.FISCH_DB || '').replace(/\/+$/, ''), tail = emu ? '?ns=demo-fisch-default-rtdb' : '';
const clean = r => { r = String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return r.length >= 4 && r.length <= 10 ? r : ''; };
const NOW = { '.sv': 'timestamp' }; let offset = 0;                               // Serverzeit minus Gerätezeit
async function call(path, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(`${base}/rooms/${path}.json${tail}`, { method: body === undefined ? 'GET' : 'PUT', body: body === undefined ? undefined : JSON.stringify(body), signal: c.signal, cache: 'no-store' });
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return await r.json();
  } finally { clearTimeout(t); }
}
const pick = (abc, n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => abc[b % abc.length]).join('');
window.Net = {
  on: !!base, emu, local, clean, room: clean(q.get('raum')), now: () => Date.now() + offset, get off() { return offset; }, set off(x) { offset = Number(x) || 0; },
  newRoom: () => pick('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 4), newId: () => pick('abcdefghijklmnopqrstuvwxyz0123456789', 16),
  async read(r) {
    const x = await call(r) || {};
    return { start: x.start || 0, list: Object.entries(x.p || {}).map(([id, p]) => ({ id, n: String(p.n), s: +p.s || 0, w: +p.w || 0 })).sort((a, b) => b.s - a.s) };
  },
  async send(r, id, n, s, w) { const t = Date.now(), x = await call(`${r}/p/${id}`, { n, s: Math.round(s), w: Math.round(w * 1000) / 1000, at: NOW }); if (x && x.at > 0) offset = x.at - (t + Date.now()) / 2; },
  start: r => call(r + '/start', NOW)
};
// Zahlen kurz und lesbar
const nf = (x, d) => x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
window.Fmt = {
  num(x) { const a = Math.abs(x); for (const [m, u] of [[1e12, ' Bio.'], [1e9, ' Mrd.'], [1e6, ' Mio.']]) if (a >= m) return nf(x / m, a >= 100 * m ? 0 : a >= 10 * m ? 1 : 2) + u; return nf(Math.round(x) || 0, 0); },
  kg: x => Math.abs(x) < 1e4 ? nf(Math.round(x) || 0, 0) + ' kg' : Math.abs(x) < 1e9 ? nf(x / 1000, Math.abs(x) < 1e5 ? 1 : 0) + ' t' : Fmt.num(x / 1000) + ' t',
  eur: x => Fmt.num(x) + ' €', pct: x => Math.round(x * 100) + ' %',
  clock: s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
};
})();
