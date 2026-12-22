/* Fischmarkt Idle – Spiellogik ohne Grafik. Läuft im Browser und in Node (siehe test.cjs).
   Zeit wird in Spieltagen gemessen, 1 Kiste = 10 kg. Haltbarkeit nach FAO: 0 °C 11,8 d, 5 °C 8 d, 10 °C 3 d.
   Preise, Nachfrage, Störungen und Messfehler sind erfunden. */
(function (root) {
'use strict';
const C = {
  days: 60, hold: 45, secPerDay: 15, step: 0.02,
  buy: 55, sell: 100, discount: 55, badCost: 20, fixed: 230, startCash: 1100,
  dateDays: 6, maxOrder: 40, discountMax: 4,
  faults: [5, 13, 20, 30, 38, 47, 54], heat: [[22, 27], [50, 54]]
};
const UP = {
  iot:   { name: 'IoT-Sensoren', cost: 500, text: 'Schlagen sofort Alarm, wenn die Kühlung ausfällt.', catch: 'Sie melden nur. Reparieren musst du.' },
  cool:  { name: 'Bessere Kühlung', cost: 900, text: '1 °C statt 5 °C. Fisch hält länger, auch bei Hitze.', catch: 'Kostet 40 € Strom pro Tag.' },
  nose:  { name: 'E-Nase', cost: 1000, text: 'Zeigt die echte Frische jeder Kiste als Farbe.', catch: '1 € pro Kiste und Tag. Bei Hitze ungenauer.' },
  fefo:  { name: 'FEFO-Regel', cost: 700, text: 'Verkauft immer zuerst, was zuerst verdirbt.', catch: 'Nur so gut wie deine Frischedaten.' },
  tech:  { name: 'Technikerin', cost: 800, text: 'Repariert die Kühlung von allein.', catch: 'Ohne IoT-Sensoren merkt sie Ausfälle spät.' },
  ai:    { name: 'KI-Prognose', cost: 1200, text: 'Bestellt jeden Tag passend zur Nachfrage.', catch: 'Rettet keinen Fisch, der schon alt ankommt.' },
  auto:  { name: 'Auto-Rabatt', cost: 1000, text: 'Startet jeden Tag selbst eine Rabattaktion.', catch: 'Zukunftsmusik: laut Interview noch nicht umgesetzt.' }
};
const has = (S, k) => !!S.up[k];
function rnd(S) { S.r = (S.r + 0x6D2B79F5) | 0; let t = Math.imul(S.r ^ (S.r >>> 15), 1 | S.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const gauss = S => (rnd(S) + rnd(S) + rnd(S) + rnd(S) - 2) * 1.73;
// Nachfrage hängt nur vom Tag ab: alle Teams bekommen denselben Markt.
function hash(n) { let t = Math.imul(n + 77, 0x9E3779B1); t ^= t >>> 15; t = Math.imul(t, 0x85EBCA6B); t ^= t >>> 13; return (t >>> 0) / 4294967296; }
const weekend = d => d % 7 >= 5;
const expected = d => (weekend(d) ? 15 : 10) * (1 + Math.max(0, d) / 75);   // der Markt wächst
const demandOf = d => Math.round(expected(d) * (0.55 + 0.9 * hash(d)));
const isHeat = d => C.heat.some(([a, b]) => d >= a && d < b);
function rate(T) { const a = 1 / 11.8, b = 1 / 8, c = 1 / 3; if (T <= 0) return a; if (T <= 5) return a + (b - a) * T / 5; return b + (c - b) * Math.min(1, (T - 5) / 5); }
const daysLeft = c => c.life * 8;               // Resttage bei 5 °C
function estimate(S, c) { return has(S, 'nose') ? daysLeft(c) + c.n * (isHeat(S.t) ? 1 : 0.3) : daysLeft(c) + c.n * 1.7; }
const zero = () => ({ bought: 0, sold: 0, disc: 0, demand: 0, served: 0, waste: 0, spoiled: 0, doubt: 0, date: 0 });
function create(seed) {
  const S = { v: 1, r: seed || 2027, t: 0, day: -1, cash: C.startCash, order: 14, up: {}, stock: [], nextId: 1, fault: false, faultAt: 0,
    temp: 5, lastDiscount: -9, build: zero(), holdStats: zero(), demand: 0, served: 0, lastDemand: null, lastMissed: 0, missed: 0, over: false, log: [] };
  for (let i = 0; i < 9; i++) add(S);
  return S;
}
function add(S) {
  const u = rnd(S);                                              // Vorgeschichte auf dem LKW, unsichtbar
  S.stock.push({ id: S.nextId++, life: u < 0.04 ? 0 : u < 0.5 ? 0.8 - rnd(S) * 0.25 : 0.5 - rnd(S) * 0.32, arr: S.t, n: gauss(S) });
}
const stats = S => S.t < C.hold ? S.build : S.holdStats;
function trash(S, c, why, ev) { const s = stats(S); s.waste++; s[why]++; ev.push({ e: 'waste', id: c.id, why }); }
function sort(S) { S.stock.sort((a, b) => estimate(S, a) - estimate(S, b)); }
function discount(S, ev, max = C.discountMax) {
  if (S.t - S.lastDiscount < 1 || !S.stock.length) return 0;
  const l = S.stock.filter(c => c.life > 0 && estimate(S, c) <= 2.5).sort((a, b) => estimate(S, a) - estimate(S, b)).slice(0, Math.max(0, Math.min(C.discountMax, max)));
  if (!l.length) return 0;
  S.lastDiscount = S.t; const s = stats(S);
  for (const c of l) { S.stock.splice(S.stock.indexOf(c), 1); S.cash += C.discount; s.disc++; ev.push({ e: 'discount', id: c.id }); }
  return l.length;
}
function repair(S, ev) { if (!S.fault) return false; S.fault = false; ev.push({ e: 'repair' }); return true; }
function buyUp(S, k) { if (S.over || S.t >= C.hold || S.up[k] || S.cash < UP[k].cost) return false; S.cash -= UP[k].cost; S.up[k] = true; if (k === 'fefo') sort(S); return true; }
function newDay(S, ev) {
  S.day++; const d = S.day;
  // Morgenkontrolle: abgelaufen oder im Zweifel weg
  for (const c of S.stock.slice()) {
    let why = null;
    if (S.t - c.arr >= C.dateDays) why = c.life > 0 ? 'date' : 'spoiled';
    else if (estimate(S, c) <= (has(S, 'nose') ? 0.3 : 1.3)) why = daysLeft(c) > 0.3 ? 'doubt' : 'spoiled';
    if (why) { S.stock.splice(S.stock.indexOf(c), 1); trash(S, c, why, ev); }
  }
  S.cash -= C.fixed + (has(S, 'cool') ? 40 : 0) + (has(S, 'nose') ? S.stock.length : 0);
  if (d > 0) { S.lastDemand = S.demand; S.lastMissed = S.missed; }
  S.demand = demandOf(d); S.served = 0; S.missed = 0;
  if (has(S, 'ai')) S.order = Math.max(0, Math.min(C.maxOrder, Math.round(demandOf(d) * 1.0 + expected(d + 1) * 0.75 - S.stock.length + 1)));
  // Kredit: 12 Kisten gehen immer, damit niemand endgültig festsitzt
  const q = Math.min(S.order, Math.max(12, Math.floor(S.cash / C.buy)));
  for (let i = 0; i < q; i++) add(S);
  S.cash -= q * C.buy; stats(S).bought += q; ev.push({ e: 'arrive', n: q, short: q < S.order });
  if (has(S, 'fefo')) sort(S);
  if (has(S, 'auto')) discount(S, ev, S.stock.length - S.demand);   // nur echte Überschüsse
  if (C.faults.includes(d)) { S.fault = true; S.faultAt = S.t; ev.push({ e: 'fault' }); }
  if (C.heat.some(h => h[0] === d)) ev.push({ e: 'heat' });
  if (d === C.hold) ev.push({ e: 'hold' });
  ev.push({ e: 'day', d });
}
function customer(S, ev) {
  const s = stats(S); s.demand++; S.served++;
  const c = S.stock.shift();
  if (!c) { S.missed++; ev.push({ e: 'missed' }); return; }
  if (c.life <= 0) { S.cash -= C.badCost; S.missed++; trash(S, c, 'spoiled', ev); ev.push({ e: 'bad' }); return; }
  S.cash += C.sell; s.sold++; s.served++; ev.push({ e: 'sale', id: c.id });
}
function tick(S, ev) {
  if (S.over) return;
  if (Math.floor(S.t + 1e-9) > S.day) newDay(S, ev);
  if (S.fault) {
    const wait = has(S, 'tech') ? (has(S, 'iot') ? 0.2 : 1.2) : 3;   // sonst fällt es erst nach 3 Tagen auf
    if (S.t - S.faultAt >= wait) repair(S, ev);
  }
  const base = has(S, 'cool') ? 1 : 5, goal = S.fault ? 10 : base + (isHeat(S.t) ? (has(S, 'cool') ? 1 : 3) : 0);
  S.temp += (goal - S.temp) * 0.15;
  const k = rate(S.temp) * C.step; for (const c of S.stock) c.life -= k;
  S.t = Math.round((S.t + C.step) * 1000) / 1000;
  const f = S.t - S.day; while (S.served < S.demand && f >= (S.served + 0.5) / S.demand) customer(S, ev);
  if (S.t >= C.days) { S.over = true; for (const c of S.stock.slice()) if (daysLeft(c) < 1) { S.stock.splice(S.stock.indexOf(c), 1); trash(S, c, 'spoiled', ev); } ev.push({ e: 'end' }); }
}
function rateOf(s) { const good = s.sold + s.disc; return good + s.waste ? good / (good + s.waste) : 0; }
function result(S) {
  const h = S.holdStats, saved = rateOf(h), service = h.demand ? h.served / h.demand : 0;
  return { score: Math.round(saved * service * 1000) / 10, saved, service, before: rateOf(S.build), cash: Math.round(S.cash) };
}
root.Engine = { C, UP, create, tick, sort, discount, repair, buyUp, estimate, daysLeft, isHeat, weekend, stats, rateOf, result, has };
if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof window !== 'undefined' ? window : globalThis);
