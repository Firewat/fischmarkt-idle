// node test.cjs – Bots spielen verschiedene Strategien; prüft, ob die Lernbotschaft in den Zahlen steckt.
const E = require('./engine.js'), assert = require('assert');
const TECH = ['iot', 'fefo', 'nose', 'tech', 'ai', 'auto'];
const bots = {
  'Nichts tun': {}, 'Nur Technik': { tech: TECH, every: 2 },
  'Blind wachsen (volle Boote)': { grow: 1, full: 1, every: 2 },
  'Wachsen, IoT ohne Handeln': { grow: 1, tech: ['iot'], every: 2, lazy: 1 },
  'Wachsen, IoT + reparieren': { grow: 1, tech: ['iot'], every: 2 },
  'Wachsen, nur KI': { grow: 1, tech: ['ai'], every: 2 },
  'Wachsen ohne Technik': { grow: 1, every: 2 },
  'Wachsen + Technik': { grow: 1, tech: TECH, every: 2 },
  'dasselbe, seltener klicken': { grow: 1, tech: TECH, every: 5 },
  'Wachsen + Technik + Zahlen': { grow: 1, tech: TECH, every: 1, tune: 1 },
  'Dumpingpreis 6 €': { grow: 1, tech: TECH, every: 2, price: 6 },
  'Alle Ware mit 50 % Rabatt': { grow: 1, tech: TECH, every: 2, disc: 50, warm: 1 }
};
const out = {}, f = n => Math.round(n).toLocaleString('de-DE').padStart(12);
for (const [name, b] of Object.entries(bots)) {
  const S = E.create(2027), todo = (b.tech || []).slice(); let first = 0, buys = 0, min = 1e9; const marks = [];
  if (b.price) S.price = b.price; if (b.disc) S.disc = b.disc; if (b.warm) S.cool = 8;
  while (!S.over) {
    const ev = []; E.tick(S, ev); min = Math.min(min, S.cash); for (const k of ['cash', 'score', 'temp', 'rep']) assert(Number.isFinite(S[k]), k);
    const day = ev.some(e => e.e === 'day'); if (day && S.day % 20 === 0) marks.push(Math.round(E.size(S, 'shop')));
    if (!b.lazy && S.fault && E.has(S, 'iot') && S.t - S.faultAt > 1) E.repair(S, ev);
    if (!day || S.day % (b.every || 1)) continue;
    const keep = Math.min(S.order, E.size(S, 'fleet')) * E.C.buy * 1.15;
    if (todo.length && S.cash - keep > E.UP[todo[0]].cost) { E.buyUp(S, todo.shift()); if (!todo.length) first = S.day; }
    if (b.grow) for (let i = 0; i < 12; i++) {
      const need = { shop: 1, fleet: E.size(S, 'fleet') / 1.45 / E.size(S, 'shop'), store: E.size(S, 'store') / 2.2 / E.size(S, 'shop') }, k = Object.keys(need).sort((a, c) => need[a] - need[c])[0];
      if (todo.length && E.UP[todo[0]].cost < E.cost(S, k) * (b.save || 4)) break;                 // erst Technik ansparen, wenn sie bezahlbar ist
      if (S.cash - keep < E.cost(S, k)) break; E.buyLv(S, k); buys++;
    }
    if (b.full) S.order = E.size(S, 'fleet'); else if (b.grow || b.tech) S.order = Math.round(E.pull(S) * E.mood(S.day + 1) ** .5 * 1.05);
    if (b.tune) { E.set(S, 'ads', E.size(S, 'shop') * .3); E.set(S, 'cool', 3); E.set(S, 'disc', 30); }
  }
  out[name] = S; console.log(name.padEnd(29), 'Punkte', f(S.score), '| Tonne', (E.wasteShare(S.sum) * 100).toFixed(0).padStart(3) + '%', '| versorgt', ((1 - S.sum.missed / S.sum.demand) * 100).toFixed(0) + '%', '| Kasse', f(S.cash), 'min', Math.round(min), '| Technik fertig', first, '| Käufe', buys, '|', marks.join(' '));
}
const s = k => out[k].score;
if (!process.argv.includes('--nur-zeigen')) {
assert(s('Wachsen + Technik') > 1.5 * s('Wachsen ohne Technik')); assert(s('Wachsen ohne Technik') > s('Blind wachsen (volle Boote)'));
assert(s('Wachsen, IoT ohne Handeln') < s('Wachsen, IoT + reparieren')); assert(s('Wachsen + Technik') > 20 * s('Nichts tun'));
assert(s('Wachsen + Technik + Zahlen') > s('Wachsen + Technik')); assert(s('Alle Ware mit 50 % Rabatt') < s('Wachsen + Technik + Zahlen'))
}
console.log('OK');
