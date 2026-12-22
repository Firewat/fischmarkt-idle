/* Fischmarkt Idle – Regeln ohne Grafik. Läuft im Browser und in Node (siehe test.cjs).
   Zeit in Spieltagen, Mengen in kg. Haltbarkeit nach FAO: 0 °C 11,8 d, 5 °C 8 d, 10 °C 3 d.
   Preise, Nachfrage, Störungen und Messfehler sind erfunden. */
(function (root) {
'use strict';
const C = {
  days: 120, secPerDay: 10, step: 0.05, startCash: 1500,
  buy: 5.5, ref: 10, ops: 1, binCost: 0.5, binPoints: 2,          // Punkte: +1 je kg verkauft, −2 je kg Tonne
  market: 100, fleet: 150, store: 240, grow: 1.25, costGrow: 1.27, // je Ausbaustufe +25 %
  dateDays: 6, critical: 2, discShare: 0.35, faultTemp: 12,
  faults: [6, 15, 23, 34, 43, 52, 63, 71, 80, 92, 101, 112], heat: [[27, 33], [74, 81], [105, 110]]
};
const LV = {
  fleet: { name: 'Flotte', cost: 190, text: 'mehr Fisch pro Tag liefern' },
  store: { name: 'Kühlhaus', cost: 190, text: 'mehr Fisch lagern' },
  shop:  { name: 'Filialen', cost: 300, text: 'mehr Kundschaft erreichen' }
};
const UP = {
  iot:  { name: 'IoT-Sensoren', cost: 500, text: 'Schlagen sofort Alarm, wenn die Kühlung ausfällt.', catch: 'Sie melden nur. Reparieren musst du.' },
  fefo: { name: 'FEFO-Regel', cost: 900, text: 'Verkauft zuerst, was zuerst verdirbt.', catch: 'Ohne E-Nase kennt sie nur das Datum.' },
  nose: { name: 'E-Nase', cost: 1500, text: 'Zeigt die echte Frische. Weniger Gutes landet im Zweifel in der Tonne.', catch: '0,10 € pro kg Wareneingang. Bei Hitze ungenauer.' },
  tech: { name: 'Technikerin', cost: 2200, text: 'Repariert die Kühlung von allein.', catch: 'Ohne IoT-Sensoren merkt sie Ausfälle spät.' },
  ai:   { name: 'KI-Prognose', cost: 3500, text: 'Bestellt jeden Tag passend zur Nachfrage.', catch: 'Rettet keinen Fisch, der schon alt ankommt.' },
  auto: { name: 'Dynamischer Rabatt', cost: 7000, text: 'Setzt den Rabatt je nach Frische selbst.', catch: 'Zukunftsmusik: laut Interview noch nicht umgesetzt.' }
};
// Zahlen, die man selbst einträgt: [kleinster, größter Wert]
const SET = { order: [0, 1e12], price: [3, 30], disc: [0, 70], ads: [0, 1e12], cool: [0, 8] };
const has = (S, k) => !!S.up[k], clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function rnd(S) { S.r = (S.r + 0x6D2B79F5) | 0; let t = Math.imul(S.r ^ (S.r >>> 15), 1 | S.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const gauss = S => (rnd(S) + rnd(S) + rnd(S) + rnd(S) - 2) * 1.73;
function hash(n) { let t = Math.imul(n + 77, 0x9E3779B1); t ^= t >>> 15; t = Math.imul(t, 0x85EBCA6B); t ^= t >>> 13; return (t >>> 0) / 4294967296; }
const weekend = d => d % 7 >= 5, isHeat = d => C.heat.some(([a, b]) => d >= a && d < b);
const mood = d => (weekend(d) ? 1.35 : 0.9) * (0.75 + 0.5 * hash(d));       // Tagesform des Markts, für alle gleich
const size = (S, k) => (k === 'shop' ? C.market : C[k]) * Math.pow(C.grow, S.lv[k]);
const cost = (S, k) => LV[k].cost * Math.pow(C.costGrow, S.lv[k]);
const adEffect = S => 1 + 0.5 * S.ads / (S.ads + 0.4 * size(S, 'shop'));
const pull = S => size(S, 'shop') * clamp(Math.pow(C.ref / S.price, 2), 0.05, 2.5) * adEffect(S) * S.rep;   // Kundschaft in kg pro Tag
function rate(T) { const a = 1 / 11.8, b = 1 / 8, c = 1 / 3; if (T <= 0) return a; if (T <= 5) return a + (b - a) * T / 5; return b + (c - b) * Math.min(1, (T - 5) / 5); }
const daysLeft = c => c.life * 8;                                            // Resttage bei 5 °C
const estimate = (S, c) => daysLeft(c) + c.n * (has(S, 'nose') ? (isHeat(S.t) ? 0.5 : 0.15) : 1.7);
const total = S => S.stock.reduce((a, c) => a + c.kg, 0);
const ledger = () => ({ demand: 0, sold: 0, disc: 0, missed: 0, waste: 0, spoiled: 0, doubt: 0, date: 0, bought: 0, income: 0, spent: 0, ops: 0, bad: 0, short: '' });
function create(seed) {
  const S = { v: 2, r: seed || 2027, t: 0, day: -1, cash: C.startCash, score: 0, order: 90, price: 10, disc: 0, ads: 0, cool: 5, temp: 5, rep: 1,
    lv: { fleet: 0, store: 0, shop: 0 }, up: {}, stock: [], fault: false, faultAt: 0, today: ledger(), sum: ledger(), hist: [], over: false };
  arrive(S, 60); for (const c of S.stock) c.life = Math.max(0.45, c.life); return S;
}
function arrive(S, kg) { for (let i = 0; i < 8; i++) S.stock.push({ kg: kg * (i ? 0.97 / 7 : 0.03), life: i ? 0.07 + 0.62 * (i - 1 + rnd(S)) / 7 : 0, arr: S.t, n: gauss(S) }); }
function book(S, k, x) { S.today[k] += x; S.sum[k] += x; }
function trash(S, c, kg, why, ev) { if (!(kg > 0)) return; c.kg -= kg; book(S, 'waste', kg); book(S, why, kg); S.score -= C.binPoints * kg; S.cash -= C.binCost * kg; book(S, 'ops', C.binCost * kg); ev.push({ e: 'waste', kg, why }); }
function sell(S, c, kg, price, k, ev) {
  if (!(kg > 0)) return;
  if (c.life <= 0) { book(S, 'bad', kg); trash(S, c, kg, 'spoiled', ev); return; }
  c.kg -= kg; S.score += kg; S.cash += kg * (price - C.ops); book(S, k, kg); book(S, 'income', kg * price); book(S, 'ops', kg * C.ops); ev.push({ e: k, kg, eur: kg * price });
}
function repair(S, ev) { if (!S.fault) return false; S.fault = false; ev.push({ e: 'repair' }); return true; }
function buyUp(S, k) { if (S.over || S.up[k] || S.cash < UP[k].cost) return false; S.cash -= UP[k].cost; S.up[k] = true; return true; }
function buyLv(S, k, max = 1) { let n = 0; while (!S.over && n < max && S.cash >= cost(S, k)) { S.cash -= cost(S, k); S.lv[k]++; n++; } return n; }
function set(S, k, x) { if (!SET[k] || !Number.isFinite(x)) return false; x = clamp(x, ...SET[k]); S[k] = k === 'price' || k === 'cool' ? Math.round(x * 10) / 10 : Math.round(x); return true; }
function newDay(S, ev) {
  const d = ++S.day;
  if (d > 0) {                                                               // Tagesabschluss
    const y = S.today, service = y.demand ? 1 - y.missed / y.demand : 1;
    S.rep = clamp(S.rep + (0.6 + 0.5 * service - 3 * (y.bad / Math.max(1, y.demand)) - S.rep) * 0.25, 0.4, 1.1);
    S.hist.push(y); if (S.hist.length > 14) S.hist.shift();
  }
  S.today = ledger();
  if (d > 0) for (const c of S.stock) {                                      // Morgenkontrolle: abgelaufen oder im Zweifel weg
    if (S.t - c.arr >= C.dateDays - 0.01) trash(S, c, c.kg, c.life > 0 ? 'date' : 'spoiled', ev);
    else if (estimate(S, c) <= (has(S, 'nose') ? 0.15 : 1.2)) trash(S, c, c.kg, daysLeft(c) > 0.15 ? 'doubt' : 'spoiled', ev);
  }
  S.stock = S.stock.filter(c => c.kg > 1e-6);
  S.cash -= S.ads; book(S, 'ops', S.ads);
  S.today.demand = pull(S) * mood(d); S.sum.demand += S.today.demand;
  const have = total(S);
  if (has(S, 'ai')) S.order = Math.max(0, Math.round(S.today.demand * 1.12 - have * 0.85));
  const credit = 0.25 * size(S, 'shop'), limits = [[size(S, 'fleet'), 'fleet'], [size(S, 'store') - have, 'store'], [Math.max(credit, S.cash / C.buy), 'cash']];
  let q = S.order; for (const [m, why] of limits) if (q > m) { q = Math.max(0, m); S.today.short = why; }
  arrive(S, q); S.cash -= q * C.buy; book(S, 'bought', q); book(S, 'spent', q * C.buy); if (has(S, 'nose')) { S.cash -= q * 0.1; book(S, 'ops', q * 0.1); }
  ev.push({ e: 'arrive', kg: q, short: S.today.short });
  if (C.faults.includes(d)) { S.fault = true; S.faultAt = S.t; ev.push({ e: 'fault' }); }
  if (C.heat.some(h => h[0] === d)) ev.push({ e: 'heat' });
  ev.push({ e: 'day', d });
}
function tick(S, ev) {
  if (S.over) return;
  if (Math.floor(S.t + 1e-9) > S.day) newDay(S, ev);
  if (S.fault && S.t - S.faultAt >= (has(S, 'tech') ? (has(S, 'iot') ? 0.2 : 1.5) : 3)) repair(S, ev);     // sonst fällt es erst nach 3 Tagen auf
  const dt = C.step; S.temp += ((S.fault ? C.faultTemp : S.cool + (isHeat(S.t) ? 2.5 : 0)) - S.temp) * 0.25;
  const have = total(S), power = have * (0.05 + 0.5 * Math.pow(1 - S.cool / 8, 2)) * dt; S.cash -= power; book(S, 'ops', power);
  const k = rate(S.temp) * dt; for (const c of S.stock) c.life -= k;
  // Rabatt nur für dringende Ware und höchstens an 35 % der Kundschaft
  let room = S.today.demand * C.discShare * dt * 1.5; const auto = has(S, 'auto');
  if (S.disc > 0 || auto) for (const c of S.stock) if (estimate(S, c) <= C.critical && room > 0) {
    const off = auto ? 25 : S.disc, kg = Math.min(room, c.kg * (1 - Math.exp(-dt * 3 * Math.pow(auto ? 1 : S.disc / 40, 1.3)))); room -= kg; sell(S, c, kg, S.price * (1 - off / 100), 'disc', ev);
  }
  // Normaler Verkauf: ohne FEFO greift die Kundschaft wahllos zu
  let want = S.today.demand * dt; const left = total(S), all = Math.min(want, left);
  if (has(S, 'fefo')) { S.stock.sort(has(S, 'nose') ? (a, b) => estimate(S, a) - estimate(S, b) : (a, b) => a.arr - b.arr); let w = all; for (const c of S.stock) { const kg = Math.min(w, c.kg); w -= kg; sell(S, c, kg, S.price, 'sold', ev); if (w <= 0) break; } }
  else if (left > 0) for (const c of S.stock) sell(S, c, c.kg * all / left, S.price, 'sold', ev);
  if (want - all > 1e-6) { book(S, 'missed', want - all); ev.push({ e: 'missed', kg: want - all }); }
  S.stock = S.stock.filter(c => c.kg > 1e-6); S.t = Math.round((S.t + dt) * 1000) / 1000;
  if (S.t >= C.days) { S.over = true; for (const c of S.stock) if (daysLeft(c) < 1) trash(S, c, c.kg, 'spoiled', ev); ev.push({ e: 'end' }); }
}
const good = l => l.sold + l.disc, wasteShare = l => good(l) + l.waste ? l.waste / (good(l) + l.waste) : 0;
root.Engine = { C, LV, UP, SET, create, tick, set, repair, buyUp, buyLv, size, cost, pull, total, estimate, daysLeft, isHeat, weekend, mood, good, wasteShare, has };
if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof window !== 'undefined' ? window : globalThis);
