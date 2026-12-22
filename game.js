/* Fischmarkt Idle – Darstellung und Bedienung. Regeln: engine.js, Raum und Rangliste: net.js. */
(() => {
'use strict';
const E = Engine, { C, UP, LV } = E, { num, kg, eur, pct, clock } = Fmt, $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const ROOM = Net.on ? Net.room : '';
const TEMPO = !ROOM || Net.local ? Math.min(100, Math.max(1, Number(q.get('tempo')) || 1)) : 1;     // ?tempo=20 zum Testen, im Raum gesperrt
const DAY = C.secPerDay / TEMPO, LEN = C.days * DAY, SEED = 2027, KEY = () => 'fischmarkt-idle-v2-' + ROOM;
const WD = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
let S = null, name = '', id = '', startAt = 0, running = false, last = 0, at = null, touched = false, rank = null, sent = false;

/* ---------- 3D-Welt (world.js) ---------- */
let W;
try { W = createWorld($('world')); }
catch (e) { console.error(e); $('card').innerHTML = '<h1>3D geht hier nicht</h1><p>Dieser Browser unterstützt kein WebGL. Bitte nimm ein anderes Gerät oder aktiviere die Hardwarebeschleunigung.</p>'; return; }
const { player, ST, clickable, camera, guest, float, fly, PIER } = W;
function drawStock() {
  const nose = E.has(S, 'nose'), all = E.total(S), n = Math.min(60, Math.ceil(60 * all / E.size(S, 'store'))), list = []; let sum = 0;
  for (const c of S.stock) { sum += c.kg; while (list.length < n && list.length < Math.round(n * sum / all)) list.push(nose ? E.estimate(S, c) : null); }
  W.drawStock(S, list, 'Tonne: ' + kg(S.sum.waste)); if (W.grow(S.lv) && running) toast('Deine Stadt wächst!', 1800);
}

/* ---------- Bewegung ---------- */
let path = []; const keys = new Set(), onPier = z => z < -11.7;
// Wegsuche auf einem 40-cm-Raster (Breitensuche), danach werden unnötige Knicke entfernt.
const GX = 33, GZ = 92, cx = i => -6.4 + (i % GX) * .4, cz = i => -23.4 + Math.floor(i / GX) * .4;
function route(tx, tz) {
  const P = player.position, free = Array.from({ length: GX * GZ }, (_, i) => !hit(cx(i), cz(i)));
  const near = (x, z) => { let b = -1, d = 1e9; for (let i = 0; i < free.length; i++) if (free[i]) { const e = Math.hypot(cx(i) - x, cz(i) - z); if (e < d) { d = e; b = i; } } return b; };
  const from = near(P.x, P.z), to = near(tx, tz), prev = new Int32Array(free.length).fill(-1), todo = [from]; prev[from] = from;
  for (let k = 0; k < todo.length && prev[to] < 0; k++) { const i = todo[k], x = i % GX; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const j = i + dx + dz * GX; if (x + dx < 0 || x + dx >= GX || j < 0 || j >= free.length || prev[j] >= 0 || !free[j] || (dx && dz && !(free[i + dx] && free[i + dz * GX]))) continue; prev[j] = i; todo.push(j); } }
  if (prev[to] < 0) return []; const pts = []; for (let i = to; i !== from; i = prev[i]) pts.unshift([cx(i), cz(i)]); if (!hit(tx, tz)) pts.push([tx, tz]);
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .1); for (let i = 1; i <= n; i++) if (hit(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
  const out = []; let at = [P.x, P.z]; for (let i = 0; i < pts.length;) { let j = pts.length - 1; while (j > i && !clear(at, pts[j])) j--; out.push(at = pts[j]); i = j + 1; } return out;
}
const go = to => { if (ST[to] && running) path = route(ST[to].x, ST[to].z); };
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null, dragged = 0;
$('world').addEventListener('pointerdown', e => { document.activeElement?.blur?.(); down = [e.clientX, e.clientY]; dragged = 0; $('world').setPointerCapture(e.pointerId); });
$('world').addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - down[0]; dragged += Math.hypot(dx, e.clientY - down[1]); down = [e.clientX, e.clientY]; if (dragged > 10) W.drag(-dx * .006); });
$('world').addEventListener('pointercancel', () => { down = null; });
$('world').addEventListener('pointerup', e => {
  const tap = down && dragged <= 10; down = null; if (!tap || !running) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); ray.layers.enable(1);
  const h = ray.intersectObjects(clickable, true)[0];
  if (h) { let o = h.object; while (o && !o.userData.id) o = o.parent; if (o) return go(o.userData.id); }
  const p = ray.ray.intersectPlane(plane, new THREE.Vector3()); if (!p) return;
  if (Math.abs(p.x) < 7 && p.z > (W.pierOpen() ? -25 : -12) && p.z < 14) path = route(p.x, p.z);
});
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = e.key.toLowerCase(), i = ['1', '2', '3', '4'].indexOf(k); if (i >= 0) go(['hafen', 'kuehl', 'theke', 'buero'][i]); keys.add(k); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
const walls = [[-3.2, -4.2, 2.35, 2.35], [5, 1.6, 1.35, 1.75], [0, 7.4, 3, .55], [-2.7, -.75, .8, .8], [1, -11.4, 1.4, .4]];
const hit = (x, z) => [...walls, ...W.blocks()].some(([a, b, w, d]) => Math.abs(x - a) < w + .3 && Math.abs(z - b) < d + .3) || (onPier(z) && !(W.pierOpen() && Math.abs(x - PIER.x) < .85));
let heading = Math.PI, manual = false, moving = false, stepT = 0;
const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function walk(dt) {
  const P = player.position, k = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0;
  let dx = k('d', 'arrowright') - k('a', 'arrowleft'), dz = k('s', 'arrowdown') - k('w', 'arrowup');
  manual = !!(dx || dz);
  if (manual) { path = []; const y = W.heading(), f = -dz, r = dx; dx = Math.sin(y) * f - Math.cos(y) * r; dz = Math.cos(y) * f + Math.sin(y) * r; }
  else if (path.length) { dx = path[0][0] - P.x; dz = path[0][1] - P.z; if (Math.hypot(dx, dz) < .12) { path.shift(); dx = dz = 0; } }
  const l = Math.hypot(dx, dz), v0 = 7.5; moving = l > 0;
  if (l) {
    const v = path.length ? Math.min(v0 * dt, l) : v0 * dt, ox = P.x, oz = P.z;
    const nx = Math.max(-6.4, Math.min(6.4, P.x + dx / l * v)), nz = Math.max(-23.4, Math.min(13, P.z + dz / l * v));
    const inside = hit(P.x, P.z);         // ein neuer Container kann genau hier auftauchen
    if (inside || !hit(nx, P.z)) P.x = nx; if (inside || !hit(P.x, nz)) P.z = nz;
    if (path.length && Math.hypot(P.x - ox, P.z - oz) < v * .05) path = [];
    heading = Math.atan2(dx, dz); stepT += dt * 13; P.y = calm ? 0 : Math.abs(Math.sin(stepT)) * .05;
  } else { P.y = 0; if (at) heading = ST[at].face; }
  if (P.z < -11.5) P.y += .26;
  W.stride(player, stepT, l ? 1 : 0); player.rotation.y = turnTo(player.rotation.y, heading, 1 - Math.exp(-dt * 12));
  let near = null; for (const s in ST) if (Math.hypot(P.x - ST[s].x, P.z - ST[s].z) < 1.1) near = s;
  if (near !== at) { at = near; ui(); $('sheet').scrollTop = 0; }
}

/* ---------- Zahlen eintragen ---------- */
function parse(t) {                                          // 1.200 = tausendzweihundert, 9,5 und 9.5 = neuneinhalb, 2 Mio geht auch
  t = t.trim().toLowerCase().replace(/kg|[€%\s°c]/g, ''); const m = /mio/.test(t) ? 1e6 : /tsd|k$/.test(t) ? 1e3 : 1; t = t.replace(/mio\.?|tsd\.?|k$/g, '');
  if (/^\d+\.\d{1,2}$/.test(t)) t = t.replace('.', ','); t = t.replace(/\./g, '').replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? Number(t) * m : NaN;
}
const round2 = x => { if (x < 100) return Math.round(x); const p = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.round(x / p) * p; };
const STEP = {
  order: (v, d) => d > 0 ? Math.max(v + 5, round2(v * 1.1)) : Math.max(0, Math.min(v - 5, round2(v / 1.1))),
  price: (v, d) => v + d * .5, disc: (v, d) => v + d * 5, cool: (v, d) => v + d,
  ads: (v, d) => { const u = round2(E.size(S, 'shop') * .1); return d > 0 ? round2(v + u) : v <= u ? 0 : round2(v - u); }
};
const shown = k => S[k].toLocaleString('de-DE', { maximumFractionDigits: 1 });
const field = (k, label, unit, off) => `<div class="num"><label for="in-${k}">${label}</label><button data-a="dn:${k}" aria-label="${label} senken" ${off ? 'disabled' : ''}>−</button><span class="in"><input id="in-${k}" data-k="${k}" inputmode="decimal" autocomplete="off" enterkeyhint="done" ${off ? 'disabled' : ''}><i>${unit}</i></span><button data-a="up:${k}" aria-label="${label} erhöhen" ${off ? 'disabled' : ''}>+</button></div>`;
const live = k => `<span data-l="${k}"></span>`;
const level = k => `<div class="lv"><div><b>${LV[k].name} ausbauen</b>${live('lv-' + k)}</div><button class="buy" data-a="lv:${k}" data-lv="${k}" aria-label="${LV[k].name} eine Stufe ausbauen">${live('co-' + k)}</button><button class="buy max" data-a="max:${k}" data-lv="${k}" aria-label="${LV[k].name} so weit wie möglich ausbauen">Max</button></div>`;

/* ---------- Oberfläche ---------- */
let sheetKey = '', toastT = 0;
function toast(t, ms = 3000) { $('toast').textContent = t; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), ms); }
const ROWS = [['Umsatz', 'inc'], ['Einkauf', 'buy'], ['Betrieb, Strom, Werbung', 'ops'], ['Gewinn', 'win'], ['In die Tonne', 'bin'], ['Kunden fehlten', 'mis']];
function sheet() {
  if (at === 'hafen') { const ai = E.has(S, 'ai'); return `<h2>Hafen</h2>${field('order', ai ? 'Bestellung (KI)' : 'Bestellung', 'kg/Tag', ai)}<p>${live('hafen')}</p>${level('fleet')}`; }
  if (at === 'kuehl') return `<h2>Kühlhaus: ${live('temp')}</h2>${S.fault ? '<p><b>Die Kühlung ist ausgefallen!</b> Der Fisch verdirbt jetzt viel schneller.</p><button class="act" data-a="repair">Kühlung reparieren</button>' : ''}
    ${E.has(S, 'nose') ? '<div class="fresh"><i id="fg"></i><i id="fy"></i><i id="fr"></i></div>' : ''}<p>${live('stock')}</p>${field('cool', 'Temperatur', '°C')}<p>${live('power')}</p>${level('store')}`;
  if (at === 'theke') { const auto = E.has(S, 'auto'); return `<h2>Theke</h2>${field('price', 'Verkaufspreis', '€/kg')}${field('disc', auto ? 'Rabatt (dynamisch)' : 'Rabatt auf Dringendes', '%', auto)}${field('ads', 'Werbung', '€/Tag')}<p>${live('theke')}</p>${level('shop')}`; }
  if (at === 'buero') return `<h2>Technik</h2>` + Object.entries(UP).map(([k, u]) => {
    const own = E.has(S, k); return `<div class="up"><b>${u.name}</b><span>${u.text}</span><span><em>Haken: ${u.catch}</em></span><button class="buy ${own ? 'own' : ''}" data-a="buy:${k}" aria-label="${u.name} ${own ? 'ist aktiv' : 'kaufen für ' + eur(u.cost)}" ${own ? 'disabled' : `data-cost="${u.cost}"`}>${own ? 'Aktiv' : eur(u.cost)}</button></div>`; }).join('') +
    `<h2>Bericht, letzte 7 Tage</h2><table class="rep">${ROWS.map(([a, b]) => `<tr><td>${a}</td><td>${live('r-' + b)}</td></tr>`).join('')}</table>`;
  return '';
}
const WHY = { fleet: 'Deine Boote schaffen nicht mehr.', store: 'Das Kühlhaus ist voll.', cash: 'Dein Geld hat nicht für alles gereicht.' };
const yday = () => S.hist[S.hist.length - 1];
function texts() {
  const y = yday(), have = E.total(S), L = {}, d = Math.max(0, S.day);
  for (const k in LV) { L['co-' + k] = eur(E.cost(S, k)); L['lv-' + k] = `${kg(E.size(S, k))} → ${kg(E.size(S, k) * C.grow)}${k === 'store' ? '' : ' pro Tag'}`; }
  if (at === 'hafen') L.hafen = (y ? `Gestern: ${kg(y.demand)} gefragt, ${kg(y.missed)} davon fehlten. ` : `Heute gefragt: etwa ${kg(S.today.demand)}. `) + (S.today.short ? WHY[S.today.short] + ' ' : '') + `Morgen ist ${WD[(d + 1) % 7]}${E.weekend(d + 1) ? ': mehr Kundschaft!' : '.'}`;
  if (at === 'kuehl') {
    const f = [0, 0, 0]; for (const c of S.stock) { const e = E.estimate(S, c); f[e > 3 ? 0 : e > 1.3 ? 1 : 2] += c.kg; }
    L.temp = Math.round(S.temp) + ' °C'; L.power = 'Kälter hält länger, kostet aber mehr Strom.';
    L.stock = `Lager: ${kg(have)} von ${kg(E.size(S, 'store'))}. ` + (E.has(S, 'nose') ? `${kg(f[0])} frisch, ${kg(f[1])} bald fällig, ${kg(f[2])} kritisch.` : 'Wie frisch der Fisch ist, kannst du nur riechen, und das ist ungenau.');
    if ($('fg')) ['fg', 'fy', 'fr'].forEach((n, i) => { $(n).style.flex = f[i] || .001; });
  }
  if (at === 'theke') L.theke = `So fragen im Schnitt ${kg(E.pull(S))} pro Tag nach. ` + (E.has(S, 'auto') ? '' : 'Rabatt gilt nur für Fisch, der bald verdirbt. ') + `Ruf: ${pct(S.rep / 1.1)}.`;
  if (at === 'buero') { const h = S.hist.slice(-7), s = k => h.reduce((a, x) => a + x[k], 0); Object.assign(L, { 'r-inc': eur(s('income')), 'r-buy': '−' + eur(s('spent')), 'r-ops': '−' + eur(s('ops')), 'r-win': eur(s('income') - s('spent') - s('ops')), 'r-bin': kg(s('waste')), 'r-mis': kg(s('missed')) }); }
  return L;
}
function tip() {
  const y = yday(), ai = E.has(S, 'ai');
  if (S.fault && E.has(S, 'iot') && !E.has(S, 'tech')) return ['Alarm: Kühlung ausgefallen! Schnell reparieren', 'kuehl', 1];
  if (!touched && S.day < 8) return ['Start: Lauf zum Hafen und trag deine Bestellmenge ein', 'hafen'];
  if (y && S.today.short === 'cash') return ['Das Geld wird knapp. Weniger bestellen, weniger wegwerfen', ai ? 'theke' : 'hafen'];
  if (y && y.waste > y.demand * .25) return ai || y.missed > 0 ? ['Viel landet in der Tonne. Hilft Rabatt oder mehr Kühlung?', 'theke'] : ['Viel landet in der Tonne. Weniger bestellen?', 'hafen'];
  if (y && y.missed > y.demand * .15) return S.today.short === 'fleet' ? ['Fisch fehlt. Bau die Flotte aus', 'hafen'] : S.today.short === 'store' ? ['Das Kühlhaus ist voll. Ausbauen!', 'kuehl'] : ai ? ['Fisch fehlt. Mehr Lager hilft', 'kuehl'] : ['Kunden gehen leer aus. Mehr bestellen?', 'hafen'];
  const spare = S.cash - Math.min(S.order, E.size(S, 'fleet')) * C.buy, next = Object.keys(UP).find(k => !S.up[k]);
  if (next && spare > UP[next].cost) return ['Geld für Technik ist da: ' + UP[next].name, 'buero'];
  if (spare > E.cost(S, 'shop')) return ['Geld übrig: Eröffne Filialen für mehr Kundschaft', 'theke'];
  if (!E.has(S, 'iot') && S.day % 8 >= 6) return ['Läuft die Kühlung noch? Schau nach', 'kuehl'];
  return S.ads ? ['Läuft. Stimmen Preis und Rabatt noch?', 'theke'] : ['Schon mal Werbung oder einen anderen Preis probiert?', 'theke'];
}
let tipTo = 'hafen';
const put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
function ui() {
  if (!S) return; const d = Math.max(0, S.day), rest = LEN - elapsed();
  put($('day'), `Tag ${Math.min(C.days, d + 1)} von ${C.days} · ${WD[d % 7]}`); put($('left'), 'noch ' + clock(rest)); $('left').className = rest < 60 ? 'hot' : '';
  $('barfill').style.width = S.t / C.days * 100 + '%'; put($('score'), num(S.score)); put($('cash'), eur(S.cash)); put($('waste'), pct(E.wasteShare(S.sum)));
  $('rankbox').hidden = !ROOM; put($('rank'), rank ? `${rank[0]}/${rank[1]}` : '–');
  const [t, to, al] = tip(); tipTo = to; put($('tip'), t + ' →'); $('tip').className = al ? 'alarm' : '';
  const can = { hafen: 'fleet', kuehl: 'store', theke: 'shop' };
  for (const b of $('nav').children) { const g = b.dataset.go; b.classList.toggle('here', g === at); b.classList.toggle('alarm', g === 'kuehl' && S.fault && E.has(S, 'iot')); b.classList.toggle('new', g === 'buero' ? Object.keys(UP).some(k => !S.up[k] && S.cash >= UP[k].cost) : S.cash >= E.cost(S, can[g])); }
  const key = [at, S.fault, ...Object.keys(S.up)].join();    // nur neu aufbauen, wenn sich die Knöpfe ändern: Eingaben bleiben erhalten
  if (key !== sheetKey) { const same = sheetKey.split(',')[0] === String(at), top = $('sheet').scrollTop; document.activeElement?.blur?.(); sheetKey = key; $('sheet').innerHTML = sheet(); if (same) $('sheet').scrollTop = top; }
  const L = texts(); for (const e of $('sheet').querySelectorAll('[data-l]')) put(e, L[e.dataset.l] || '');
  for (const b of $('sheet').querySelectorAll('[data-lv]')) b.disabled = S.cash < E.cost(S, b.dataset.lv);
  for (const b of $('sheet').querySelectorAll('[data-cost]')) b.disabled = S.cash < +b.dataset.cost;
  for (const i of $('sheet').querySelectorAll('input')) { const v = i.dataset.k === 'disc' && E.has(S, 'auto') ? 'auto' : shown(i.dataset.k); if (i !== document.activeElement && i.value !== v) i.value = v; }
}
$('sheet').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || !running) return; const [a, k] = b.dataset.a.split(':');
  if (a === 'up' || a === 'dn') { E.set(S, k, STEP[k](S[k], a === 'up' ? 1 : -1)); touched = true; }
  if (a === 'repair' && E.repair(S, [])) toast('Repariert! Die Temperatur sinkt wieder.');
  if (a === 'lv') E.buyLv(S, k);
  if (a === 'max') { const n = E.buyLv(S, k, 200); if (n) toast(`${LV[k].name}: ${n} ${n > 1 ? 'Stufen' : 'Stufe'} ausgebaut`); }
  if (a === 'buy' && E.buyUp(S, k)) toast('Jetzt aktiv: ' + UP[k].name);
  ui(); drawStock(); save();
});
$('sheet').addEventListener('focusin', e => { if (e.target.dataset.k) e.target.select(); });
$('sheet').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.k) e.target.blur(); });
$('sheet').addEventListener('change', e => {
  const k = e.target.dataset.k; if (!k || !running) return; const x = parse(e.target.value), [lo, hi] = E.SET[k];
  if (!E.set(S, k, x)) toast('Bitte eine Zahl eingeben.'); else { touched = true; if (x < lo || x > hi) toast(`Möglich sind ${lo} bis ${num(hi)}.`); save(); }
  setTimeout(ui);
});
$('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.go); }); $('tip').onclick = () => go(tipTo);
// Bildschirmtastatur: Eingabefeld darüber schieben
const vv = window.visualViewport;
if (vv) {
  const f = () => { const h = Math.max(0, innerHeight - vv.height - vv.offsetTop), open = h > 120 && !!document.activeElement?.dataset?.k; document.body.classList.toggle('typing', open); $('bottom').style.marginBottom = open ? h + 'px' : ''; };
  vv.addEventListener('resize', f); vv.addEventListener('scroll', f);
}

let sold = 0, cheap = 0, miss = 0, showT = 0;
function show(ev) {
  let bin = 0;
  for (const e of ev) {
    if (e.e === 'sold') sold += e.eur; if (e.e === 'disc') cheap += e.eur; if (e.e === 'missed') miss += e.kg; if (e.e === 'waste') bin += e.kg;
    if (e.e === 'arrive') W.arrive();
    if (e.e === 'heat') toast('Hitzewelle! Einige Tage lang verdirbt Fisch schneller.', 4500);
    if (e.e === 'fault' && E.has(S, 'iot')) toast('IoT-Alarm: Die Kühlung ist ausgefallen!');
    if (e.e === 'end') setTimeout(finish, 600);
  }
  if (bin >= 1) { for (let i = 0; i < 3; i++) fly([-2.4, 1, -4], [-2.7, 1.2, -.75]); float('−' + kg(bin), 'bad', -2.7, 2.4, -.75); }
  const now = performance.now(); if (now - showT < 1100) return; showT = now;
  if (sold >= 1) { guest('ok'); float('+' + eur(sold), 'good', (now % 5 - 2) * .8, 1.7, 7.4); } if (cheap >= 1) float('+' + eur(cheap), 'sale', -1.6, 2, 7); if (miss > S.today.demand * .02) guest('leer');
  sold = cheap = miss = 0;
}

/* ---------- Zeit, Speichern ---------- */
const elapsed = () => ((ROOM ? Net.now() : Date.now()) - startAt) / 1000;
function store(x) { try { localStorage.setItem(KEY(), JSON.stringify(x)); } catch (e) { /* privates Fenster */ } }
const save = () => store({ S, name, id, startAt, touched, off: Net.off });
function load() { try { return JSON.parse(localStorage.getItem(KEY())) || null; } catch (e) { return null; } }
// Der Spieltag folgt immer der Uhr: Sperren, Neuladen oder spätes Einsteigen verschiebt nichts.
function advance() { const goal = Math.min(C.days, elapsed() / DAY), ev = []; while (!S.over && S.t + C.step <= goal + 1e-6) E.tick(S, ev); return ev; }
function catchUp() {
  const t = S.t, p = S.score, w = S.sum.waste, c = S.cash; advance(); save(); ui(); drawStock(); if (S.over) return finish();
  const days = Math.round(S.t - t), sign = x => x >= 0 ? '+' : ''; if (days < 1) return;
  card(`<h1>Während du weg warst</h1><p>Dein Markt lief ${days === 1 ? 'einen Tag' : days + ' Tage'} ohne dich.</p><table><tr><td>Punkte</td><td>${sign(S.score - p)}${num(S.score - p)}</td></tr><tr><td>In die Tonne</td><td>${kg(S.sum.waste - w)}</td></tr><tr><td>Kasse</td><td>${sign(S.cash - c)}${eur(S.cash - c)}</td></tr></table><button class="act" id="ok">Weiter</button>`);
  $('ok').onclick = closeCard;
}
function card(h) { $('card').innerHTML = h; $('overlay').hidden = false; $('overlay').scrollTop = 0; }
function closeCard() { $('overlay').hidden = true; }
let wake = null; async function stayAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch (e) { /* optional */ } }
const pause = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Raum ---------- */
let syncing = false, syncT = 0, waiting = 0;
async function sync() {                                      // eigenen Stand melden, Platz holen
  if (!ROOM || !S || syncing) return; syncing = true; const done = S.over;
  try { await Net.send(ROOM, id, name, S.score, E.wasteShare(S.sum)); if (done) sent = true; const r = await Net.read(ROOM), i = r.list.findIndex(x => x.id === id); rank = i < 0 ? null : [i + 1, r.list.length, r.list]; }
  catch (e) { rank = null; if (done && (e.status === 401 || e.status === 403)) sent = null; } finally { syncing = false; }
}
async function lobby() {
  const me = ++waiting; card(`<h1>Du bist dabei</h1><p class="team" id="tn"></p><p>Raum <b>${ROOM}</b>. Es geht los, sobald die Spielleitung startet. Lass diese Seite offen.</p><p id="who" class="fine">Verbinde …</p><button class="act alt" id="back">Namen ändern</button>`);
  $('tn').textContent = name; $('back').onclick = () => { waiting++; store({ name, id }); startCard(); }; stayAwake();
  let joined = false;
  while (me === waiting) {
    try {
      if (!joined) { const r = await Net.read(ROOM); if (me !== waiting) return; if (r.start && Date.now() - r.start > (LEN + 60 / TEMPO) * 1000) return tooLate(); await Net.send(ROOM, id, name, 0, 0); joined = true; store({ name, id, joined: 1 }); }
      const r = await Net.read(ROOM); if (me !== waiting) return;
      if (r.start) { startAt = r.start; if (elapsed() >= LEN) return tooLate(); S = E.create(SEED); touched = false; begin(); if (elapsed() > 8) catchUp(); return; }
      put($('who'), r.list.length === 1 ? 'Bisher bist du allein im Raum.' : `${r.list.length} sind im Raum.`);
    } catch (e) { if (me !== waiting) return; if (!joined && (e.status === 401 || e.status === 403)) return tooLate(); put($('who'), 'Keine Verbindung zum Raum. Ich versuche es weiter …'); }
    await pause(2000);
  }
}
const alone = () => { location.href = './' + (Net.emu ? '?emu' : ''); };
function tooLate() { waiting++; const r = ROOM; card(`<h1>Runde vorbei</h1><p>Im Raum <b>${r}</b> ist die Zeit schon abgelaufen. Scanne den neuen Code am Beamer oder spiel allein.</p><button class="act" id="solo">Allein spielen</button>`); $('solo').onclick = alone; }

/* ---------- Ablauf ---------- */
function begin() { waiting++; running = true; sent = false; rank = null; path = []; player.position.set(1, 0, 3); heading = Math.PI; lastWall = Date.now(); $('hud').hidden = $('bottom').hidden = false; closeCard(); stayAwake(); save(); ui(); drawStock(); }
function startCard() {
  const old = load();
  card(`<h1>Fischmarkt Idle</h1><p>Bau in ${Math.round(C.days * C.secPerDay / 60)} Minuten das größte Fischunternehmen auf, ohne Fisch zu verschwenden.</p>
  <ul class="pts"><li><b>+1 Punkt</b> je kg verkauft</li><li><b>−${C.binPoints} Punkte</b> je kg in der Tonne</li></ul>
  <p>Tippe unten auf eine Station, deine Figur läuft hin. Trag dort deine Zahlen ein und bau aus. Alles läuft weiter, auch wenn du nicht hinsiehst.</p>
  <label for="name">Spitzname</label><input id="name" maxlength="18" autocomplete="off" placeholder="z. B. Hering 7">
  ${!ROOM && Net.on ? '<label for="code">Raumcode (leer = allein spielen)</label><input id="code" maxlength="10" autocomplete="off" autocapitalize="characters">' : ''}
  <button class="act" id="start">${ROOM ? 'Raum ' + ROOM + ' beitreten' : 'Los geht’s'}</button>
  <p class="fine">Erfundenes Lehrszenario, keine Regeln für echte Lebensmittel. ${ROOM ? 'Alle im Raum sehen deinen Spitznamen und deine Punkte. Nimm besser nicht deinen echten Namen.' : 'Allein bleibt der Spielstand nur auf deinem Gerät.'}</p>`);
  $('name').value = old?.name || '';
  $('start').onclick = () => {
    name = $('name').value.trim().slice(0, 18) || 'Hering ' + (10 + Math.floor(Math.random() * 90)); const code = $('code')?.value.trim();
    if (code) { const r = Net.clean(code); if (!r) return toast('Der Raumcode hat mindestens 4 Zeichen.'); location.search = '?raum=' + r + (Net.emu ? '&emu' : ''); return; }
    id = old?.id || Net.newId(); if (ROOM) return lobby(); startAt = Date.now(); S = E.create(SEED); touched = false; begin();
  };
}
function finish() {
  running = false; save(); wake?.release?.().catch(() => {}); drawStock(); ui();
  const s = S.sum, ws = E.wasteShare(s), causes = [['Verdorben', s.spoiled], ['Im Zweifel weggeworfen, war noch gut', s.doubt], ['Datum abgelaufen, sonst noch gut', s.date]].sort((a, b) => b[1] - a[1]);
  const lesson = ws > .2 ? 'Jedes fünfte Kilo oder mehr landete in der Tonne. Das kostet dreifach: Einkauf, Entsorgung und Punkte. Weniger zu bestellen hätte dich schneller wachsen lassen.'
    : ws > .08 ? 'Du bist gewachsen, aber der Abfall wuchs mit. Messen, richtig sortieren und passend bestellen hätten zusammen am meisten gebracht.'
    : S.lv.shop < 12 ? 'Wenig Abfall! Das gesparte Geld hätte noch mehr Wachstum erlaubt.' : 'Stark! Du bist gewachsen, ohne dass der Abfall mitgewachsen ist.';
  card(`<p class="team" id="tn"></p><h1>Dein Ergebnis</h1><div class="score">${num(S.score)}</div><p>Punkte</p><div id="place"></div>
  <table><tr><td>Verkauft</td><td>${kg(E.good(s))}</td></tr><tr><td>In der Tonne</td><td>${kg(s.waste)} (${pct(ws)})</td></tr><tr><td>Kasse</td><td>${eur(S.cash)}</td></tr><tr><td>Technik</td><td>${Object.keys(S.up).length} von ${Object.keys(UP).length}</td></tr></table>
  <h2>Warum in der Tonne?</h2><table>${causes.map(c => `<tr><td>${c[0]}</td><td>${kg(c[1])}</td></tr>`).join('')}</table>
  <h2>Was heißt das?</h2><p>${lesson}</p><p><b>Diskutiert:</b> Welche Investition hat allein wenig gebracht und erst mit einer anderen gewirkt?</p>
  <button class="act alt" id="again">${ROOM ? 'Noch mal allein spielen' : 'Neues Spiel'}</button>`);
  $('tn').textContent = name; const mine = ++waiting;
  $('again').onclick = () => { if (ROOM) return alone(); waiting++; store({ name, id }); $('hud').hidden = $('bottom').hidden = true; startCard(); };
  if (ROOM) finalRank(mine);
}
async function finalRank(mine) {                             // Endstand sicher melden, danach Platz aktualisieren
  for (let i = 0; i < 40 && mine === waiting; i++) {
    await sync(); if (mine !== waiting || !$('place')) return;
    if (rank) {
      const ol = document.createElement('ol'), h = document.createElement('h2'); ol.className = 'top'; h.textContent = `Platz ${rank[0]} von ${rank[1]}`;
      rank[2].slice(0, 5).forEach((x, j) => { const li = document.createElement('li'), n = document.createElement('span'), b = document.createElement('b'); n.textContent = `${j + 1}. ${x.n}`; b.textContent = num(x.s); if (x.id === id) li.className = 'me'; li.append(n, b); ol.append(li); });
      $('place').replaceChildren(h, ol);
    } else $('place').textContent = sent === null ? 'Die Runde ist geschlossen. Es zählt dein letzter gemeldeter Stand.' : 'Deine Punkte sind noch nicht übertragen. Ich versuche es weiter …';
    if (sent === null) return; await pause(4000);
  }
}
document.addEventListener('visibilitychange', () => { if (!running) return; if (document.hidden) save(); else stayAwake(); });
addEventListener('pagehide', () => { if (running) save(); });

/* ---------- Bild für Bild ---------- */
let uiT = 0, saveT = 0, lastWall = Date.now();
function frame(now) {
  requestAnimationFrame(frame); const wall = Date.now(), gap = Math.max(0, (wall - lastWall) / 1000); lastWall = wall;
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
  if (running) {
    if (gap > 12) catchUp(); else show(advance());
    walk(dt); if ((uiT += dt) > .2) { uiT = 0; ui(); drawStock(); } if ((saveT += dt) > 4) { saveT = 0; if (running) save(); } if (running && ROOM && now - syncT > 5000) { syncT = now; sync(); }
  } else heading = Math.PI + Math.sin(now / 9000) * .5;
  const wide = innerHeight <= 520, sheetH = at && !wide ? $('sheet').offsetHeight : 0;
  W.update(dt, now, { at, heading, manual, moving, calm, covered: running && !wide ? (sheetH + 60 - $('hud').offsetHeight) / 2 : 0 });
}
const old = load();
if (old?.S?.v === 2) { ({ S, name, id, startAt, touched } = old); Net.off = old.off; if (S.over) finish(); else { begin(); catchUp(); } }       // Neuladen setzt fort
else if (ROOM && old?.joined) { ({ name, id } = old); lobby(); } else startCard();
requestAnimationFrame(frame);
window.Fischmarkt = { get state() { return S; }, get at() { return at; }, go, goTo: (x, z) => { path = route(x, z); }, put: (x, z) => { player.position.set(x, 0, z); }, parse, get room() { return ROOM; }, get rank() { return rank; }, get pos() { return [player.position.x, player.position.z]; } };      // nur zum Testen
})();
