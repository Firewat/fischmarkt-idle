// node test.cjs – Bots spielen mit verschiedenen Strategien; prüft, ob die Lernbotschaft in den Zahlen steckt.
const E = require('./engine.js'), assert = require('assert');
const bots = {
  'Nichts tun': {}, 'Nur doppelt bestellen': { order: 28 }, 'Fast nichts bestellen': { order: 4 },
  'Nur IoT': { buy: ['iot'] }, 'Nur E-Nase': { buy: ['nose'] }, 'Nur KI-Prognose': { buy: ['ai'] },
  'E-Nase + FEFO + Rabatt': { buy: ['nose', 'fefo', 'auto'] },
  'Perfekt von Hand': { hand: 1 }, 'Von Hand, jeden 3. Tag': { hand: 3 }, 'Hand 3. Tag+Nase+Kühlung+KI': { hand: 3, buy: ['nose', 'cool', 'ai'] },
  'Alles automatisch': { buy: ['iot', 'nose', 'cool', 'fefo', 'tech', 'ai', 'auto'] }
};
const out = {};
for (const [name, b] of Object.entries(bots)) {
  const N = 60; let a = { score: 0, saved: 0, service: 0, before: 0, cash: 0, done: 0, min: 1e9 };
  for (let i = 1; i <= N; i++) {
    const S = E.create(i * 991), todo = (b.buy || []).slice(); let last = 0; if (b.order) S.order = b.order;
    while (!S.over) {
      const ev = []; E.tick(S, ev); a.min = Math.min(a.min, S.cash);
      while (todo.length && S.cash > E.UP[todo[0]].cost + 700 && E.buyUp(S, todo[0])) { todo.shift(); if (!todo.length) last = S.t; }
      if (b.hand && ev.some(e => e.e === 'day') && S.day % (b.hand) === 0) { E.sort(S); E.discount(S, ev); if (S.fault && S.t - S.faultAt > .8) E.repair(S, ev);
        S.order = Math.max(0, Math.min(40, (E.weekend(S.day + 1) ? 19 : 13) * (1 + S.day / 75) - Math.max(0, S.stock.length - S.demand) | 0)); }
      if (b.hand && S.fault && S.t - S.faultAt > .5) E.repair(S, ev);
      assert(Number.isFinite(S.cash)); assert(S.stock.length < 300);
    }
    const r = E.result(S); for (const k of ['score', 'saved', 'service', 'before', 'cash']) a[k] += r[k] / N; a.done += last / N;
  }
  out[name] = a;
  console.log(name.padEnd(27), 'Score', a.score.toFixed(1).padStart(5), '| gerettet', (a.saved * 100).toFixed(0) + '%', 'vorher', (a.before * 100).toFixed(0) + '%', '| versorgt', (a.service * 100).toFixed(0) + '%', '| Kasse', a.cash.toFixed(0), 'min', a.min.toFixed(0), '| fertig Tag', a.done.toFixed(0));
}
const s = k => out[k].score;
// Einzelne Technik bringt kaum etwas, die sinnvolle Kombination viel. Masse und Knauserei verlieren.
for (const k of ['Nur IoT', 'Nur E-Nase', 'Nur KI-Prognose', 'Nichts tun']) assert(s('Alles automatisch') > s(k) + 15, k);
assert(Math.abs(s('Nur IoT') - s('Nichts tun')) < 2);
assert(s('Nur doppelt bestellen') < s('Nichts tun')); assert(s('Fast nichts bestellen') < 30);
assert(s('Von Hand, jeden 3. Tag') > s('Nichts tun') + 5); assert(s('Alles automatisch') < 97);
console.log('OK');
