/* Fischmarkt Idle – Darstellung und Bedienung. Die Regeln stehen in engine.js. */
(() => {
'use strict';
const E = Engine, { C, UP } = E, $ = id => document.getElementById(id);
const TEMPO = Math.min(100, Math.max(1, Number(new URLSearchParams(location.search).get('tempo')) || 1));   // ?tempo=20 zum Testen
const DAY = C.secPerDay / TEMPO, KEY = 'fischmarkt-idle-v1', SEED = 2027;
const eur = n => Math.round(n).toLocaleString('de-DE') + ' €', pct = x => Math.round(x * 100) + ' %', kg = n => (n * 10).toLocaleString('de-DE') + ' kg';
const WD = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
let S = null, team = '', running = false, last = 0, at = null, ordered = false;

/* ---------- 3D-Welt (world.js) ---------- */
let W;
try { W = createWorld($('world')); }
catch (e) { console.error(e); $('card').innerHTML = '<h1>3D geht hier nicht</h1><p>Dieser Browser unterstützt kein WebGL. Bitte nimm ein anderes Gerät oder aktiviere die Hardwarebeschleunigung.</p>'; return; }
const { player, ST, clickable, camera, guest, float, fly } = W;
const drawStock = () => W.drawStock(S, c => E.has(S, 'nose') ? E.estimate(S, c) : null, kg);

/* ---------- Bewegung ---------- */
let path = []; const keys = new Set();
function go(id) { const s = ST[id]; if (!s || !running) return; path = [[1, player.position.z], [1, s.z], [s.x, s.z]].filter(([x, z], i) => i === 2 || Math.hypot(x - player.position.x, z - player.position.z) > .2); }
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null, dragged = 0;
$('world').addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; dragged = 0; $('world').setPointerCapture(e.pointerId); });
$('world').addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - down[0]; dragged += Math.hypot(dx, e.clientY - down[1]); down = [e.clientX, e.clientY]; if (dragged > 10) W.drag(-dx * .006); });
$('world').addEventListener('pointercancel', () => { down = null; });
$('world').addEventListener('pointerup', e => {
  const tap = down && dragged <= 10; down = null; if (!tap || !running) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); ray.layers.enable(1);
  const h = ray.intersectObjects(clickable, true)[0];
  if (h) { let o = h.object; while (o && !o.userData.id) o = o.parent; if (o) return go(o.userData.id); }
  const p = ray.ray.intersectPlane(plane, new THREE.Vector3()); if (p && Math.abs(p.x) < 7 && p.z > -12 && p.z < 14) path = [[p.x, p.z]];
});
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = e.key.toLowerCase(), i = ['1', '2', '3', '4'].indexOf(k); if (i >= 0) go(['hafen', 'kuehl', 'theke', 'buero'][i]); keys.add(k); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
const walls = [[-3.2, -4.2, 2.35, 2.35], [5, 1.6, 1.35, 1.75], [0, 7.4, 3, .55], [-2.7, -.75, .8, .8], [1, -11.4, 1.4, .4]];
const hit = (x, z) => walls.some(([a, b, w, d]) => Math.abs(x - a) < w + .3 && Math.abs(z - b) < d + .3);
let heading = Math.PI, manual = false, moving = false, stepT = 0;
const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function walk(dt) {
  const P = player.position, k = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0;
  let dx = k('d', 'arrowright') - k('a', 'arrowleft'), dz = k('s', 'arrowdown') - k('w', 'arrowup');
  manual = !!(dx || dz);
  if (manual) { path = []; const y = W.heading(), f = -dz, r = dx; dx = Math.sin(y) * f - Math.cos(y) * r; dz = Math.cos(y) * f + Math.sin(y) * r; }
  else if (path.length) { dx = path[0][0] - P.x; dz = path[0][1] - P.z; if (Math.hypot(dx, dz) < .12) { path.shift(); dx = dz = 0; } }
  const l = Math.hypot(dx, dz); moving = l > 0;
  if (l) {
    const v = path.length ? Math.min(5.6 * dt, l) : 5.6 * dt, ox = P.x, oz = P.z;
    const nx = Math.max(-6.4, Math.min(6.4, P.x + dx / l * v)), nz = Math.max(-11.6, Math.min(13, P.z + dz / l * v));
    if (!hit(nx, P.z)) P.x = nx; if (!hit(P.x, nz)) P.z = nz;
    if (path.length && Math.hypot(P.x - ox, P.z - oz) < v * .05) path = [];
    heading = Math.atan2(dx, dz); stepT += dt * 11; P.y = calm ? 0 : Math.abs(Math.sin(stepT)) * .05;
  } else { P.y = 0; if (at) heading = ST[at].face; }
  W.stride(player, stepT, l ? 1 : 0); player.rotation.y = turnTo(player.rotation.y, heading, 1 - Math.exp(-dt * 12));
  let near = null; for (const id in ST) if (Math.hypot(P.x - ST[id].x, P.z - ST[id].z) < 1.1) near = id;
  if (near !== at) { at = near; sheetHtml = null; ui(); $('sheet').scrollTop = 0; }
}

/* ---------- Oberfläche ---------- */
let sheetHtml = null, pressing = false, toastT = 0;
addEventListener('pointerdown', () => { pressing = true; }, true);
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => setTimeout(() => { pressing = false; }, 60), true);
function toast(t, ms = 3200) { $('toast').textContent = t; $('toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('show'), ms); }
const inHold = () => S.t >= C.hold;
function sheet() {
  const n = S.stock.length, d = Math.max(0, S.day), b = (a, t, off, cls = 'act') => `<button class="${cls}" data-a="${a}" ${off ? 'disabled' : ''}>${t}</button>`;
  if (at === 'hafen') {
    const ai = E.has(S, 'ai'), first = S.lastDemand === null;
    return `<h2>Hafen</h2><p>Jeden Morgen kommen neue Kisten. Eine kostet ${C.buy} €, verkauft bringt sie ${C.sell} €.</p>
    <div class="step">${b('minus', '−', ai, '')}<b>${S.order}<small>Kisten pro Tag${ai ? ' · KI bestellt' : ''}</small></b>${b('plus', '+', ai, '')}</div>
    <p>${first ? 'Heute' : 'Gestern'} wollten <b>${first ? S.demand : S.lastDemand}</b> Kunden Fisch${S.lastMissed ? `, <b>${S.lastMissed}</b> gingen leer aus` : ''}. Morgen ist ${WD[(d + 1) % 7]}${E.weekend(d + 1) ? ': mehr Kundschaft!' : '.'}</p>`;
  }
  if (at === 'kuehl') {
    const nose = E.has(S, 'nose'), fefo = E.has(S, 'fefo'); let g = 0, y = 0, r = 0;
    for (const c of S.stock) { const e = E.estimate(S, c); if (e > 3) g++; else if (e > 1.3) y++; else r++; }
    return `<h2>Kühlhaus: ${Math.round(S.temp)} °C</h2>${S.fault ? '<p><b>Die Kühlung ist ausgefallen!</b> Der Fisch verdirbt jetzt schneller.</p>' + b('repair', 'Kühlung reparieren') : ''}
    ${nose ? `<div class="fresh"><i style="flex:${g};background:#3cb371"></i><i style="flex:${y};background:#f2b632"></i><i style="flex:${r};background:#d9483b"></i></div><p>${n} Kisten: ${g} frisch, ${y} bald fällig, ${r} kritisch</p>` : `<p>${n} Kisten. Wie frisch sie sind, kannst du nur riechen, und das ist ungenau.</p>`}
    ${b('sort', fefo ? 'FEFO sortiert automatisch' : 'Dringendes nach vorn sortieren', fefo || !n, 'act alt')}`;
  }
  if (at === 'theke') {
    const wait = S.t - S.lastDiscount < 1;
    return `<h2>Theke</h2><p>Heute noch <b>${Math.max(0, S.demand - S.served)}</b> Kunden, <b>${n}</b> Kisten auf Lager.</p>
    ${b('discount', wait ? 'Rabattaktion läuft (1 pro Tag)' : `Rabatt: bis zu ${C.discountMax} dringende Kisten für je ${C.discount} €`, wait || !n)}<p style="margin-top:8px">Rabatt rettet Fisch, bringt aber keinen Gewinn. Rabattierte Kisten fehlen später an der Theke.</p>`;
  }
  if (at === 'buero') return `<h2>Büro</h2><p>${inHold() ? 'Halten-Phase: Käufe sind gesperrt.' : 'Kaufe Technik und Personal. Alles arbeitet auch ohne dich weiter.'}</p>` + Object.entries(UP).map(([k, u]) => {
    const own = E.has(S, k); return `<div class="up"><b>${u.name}</b><span>${u.text}</span><span><em>Haken: ${u.catch}</em></span>${b('buy:' + k, own ? 'Aktiv' : eur(u.cost), own || inHold() || S.cash < u.cost, own ? 'own' : '')}</div>`; }).join('');
  return '';
}
function tip() {
  const n = S.stock.length, ai = E.has(S, 'ai');
  if (S.fault && E.has(S, 'iot')) return ['Alarm: Kühlung ausgefallen! Schnell reparieren', 'kuehl', 1];
  if (!ordered && !ai && S.day < 6) return ['Start: Geh zum Hafen und lege die Bestellmenge fest', 'hafen'];
  if (E.isHeat(S.t) && !E.has(S, 'cool')) return ['Hitzewelle! Fisch verdirbt schneller, halte das Lager klein', 'hafen'];
  if (S.lastMissed > 2 && !ai) return [`${S.lastMissed} Kunden gingen gestern leer aus. Mehr bestellen?`, 'hafen'];
  if (S.day > 1 && n > S.demand * 2.1) return ['Viel auf Lager. Rabatt geben oder weniger bestellen', S.t - S.lastDiscount < 1 ? 'hafen' : 'theke'];
  if (!inHold() && Object.keys(UP).some(k => !S.up[k] && S.cash >= UP[k].cost + 300)) return ['Du hast Geld für Technik. Ab ins Büro', 'buero'];
  if (S.day % 5 === 3 && !E.has(S, 'iot')) return ['Läuft die Kühlung noch? Schau im Kühlhaus nach', 'kuehl'];
  return inHold() ? ['Jetzt zählt es: wenig Abfall, keine leere Theke', 'theke'] : ['Dein Markt läuft. Wo geht Fisch verloren?', 'kuehl'];
}
let tipTo = 'hafen';
const put = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
function ui() {
  if (!S) return; const d = Math.max(0, S.day), s = E.stats(S);
  put('day', `Tag ${Math.min(C.days, d + 1)} von ${C.days} · ${WD[d % 7]}`); put('phase', inHold() ? 'HALTEN: zählt!' : `Aufbau: noch ${Math.max(1, C.hold - d)} Tage`);
  $('barfill').style.width = S.t / C.days * 100 + '%'; $('barfill').style.background = inHold() ? 'var(--orange)' : '';
  put('cash', eur(S.cash)); put('saved', s.sold + s.disc + s.waste ? pct(E.rateOf(s)) : '–'); put('served', s.demand ? pct(s.served / s.demand) : '–');
  const [t, to, al] = tip(); tipTo = to; put('tip', t + ' →'); $('tip').className = al ? 'alarm' : '';
  const canBuy = !inHold() && Object.keys(UP).some(k => !S.up[k] && S.cash >= UP[k].cost);
  for (const b of $('nav').children) { const id = b.dataset.go; b.classList.toggle('here', id === at); b.classList.toggle('alarm', id === 'kuehl' && S.fault && E.has(S, 'iot')); b.classList.toggle('new', id === 'buero' && canBuy); }
  if (pressing) return;
  const h = sheet(); if (h === sheetHtml) return;
  const f = document.activeElement?.dataset?.a, top = $('sheet').scrollTop; $('sheet').innerHTML = sheetHtml = h; $('sheet').scrollTop = top;
  if (f) $('sheet').querySelector(`[data-a="${f}"]`)?.focus({ preventScroll: true });
}
$('sheet').addEventListener('click', e => {
  const a = e.target.closest('[data-a]')?.dataset.a; if (!a || !running) return; const ev = [];
  if (a === 'plus' || a === 'minus') { S.order = Math.max(0, Math.min(C.maxOrder, S.order + (a === 'plus' ? 1 : -1))); ordered = true; }
  if (a === 'repair' && E.repair(S, ev)) toast('Repariert! Die Temperatur sinkt wieder.');
  if (a === 'sort') { E.sort(S); toast(E.has(S, 'nose') ? 'Sortiert: Dringendes wird zuerst verkauft.' : 'Nach Geruch sortiert. Hoffentlich lag die Nase richtig.'); }
  if (a === 'discount') { const n = E.discount(S, ev); toast(n ? `${n} Kisten günstig verkauft statt weggeworfen.` : 'Gerade scheint keine Kiste dringend zu sein.'); }
  if (a.startsWith('buy:') && E.buyUp(S, a.slice(4))) toast('Jetzt aktiv: ' + UP[a.slice(4)].name);
  show(ev); pressing = false; ui(); drawStock(); save();
});
$('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.go); }); $('tip').onclick = () => go(tipTo);
function show(ev) {
  let bin = 0;
  for (const e of ev) {
    if (e.e === 'sale') { guest('ok'); float('+' + C.sell + ' €', 'good', (e.id % 5 - 2) * .9, 1.7, 7.4); }
    if (e.e === 'missed') guest('leer'); if (e.e === 'bad') guest('igitt');
    if (e.e === 'waste') { bin++; fly([-2.4, 1, -4], [-2.7, 1.2, -.75]); }
    if (e.e === 'discount') float('+' + C.discount + ' €', 'sale', -1.6, 2, 7);
    if (e.e === 'arrive') { W.arrive(); if (e.short) toast('Dein Geld reicht nicht für die ganze Bestellung.'); }
    if (e.e === 'heat') toast('Hitzewelle! Einige Tage lang verdirbt Fisch schneller.', 4500);
    if (e.e === 'fault' && E.has(S, 'iot')) toast('IoT-Alarm: Die Kühlung ist ausgefallen!');
    if (e.e === 'hold') toast('Halten-Phase! Ab jetzt zählt dein Ergebnis. Keine Käufe mehr.', 5500);
    if (e.e === 'end') setTimeout(finish, 900);
  }
  if (bin) float('−' + kg(bin), 'bad', -2.7, 2.4, -.75);
}

/* ---------- Zeit, Speichern, Ablauf ---------- */
function save() { try { localStorage.setItem(KEY, JSON.stringify({ S, team, ordered, last: Date.now() })); } catch (e) { /* privates Fenster */ } }
function load() { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && x.S && x.S.v === 1 ? x : null; } catch (e) { return null; } }
let acc = 0;
function advance(sec) { acc += sec / DAY; const ev = []; while (acc >= C.step && !S.over) { E.tick(S, ev); acc -= C.step; } return ev; }
const sum = k => S.build[k] + S.holdStats[k];
function catchUp(sec) {                                     // Handy war gesperrt: verpasste Zeit exakt nachrechnen
  const t = S.t, cash = S.cash, w = sum('waste'), s = sum('sold') + sum('disc');
  advance(sec); save(); ui(); drawStock(); if (S.over) return finish();
  const m = S.cash - cash;
  card(`<h1>Während du weg warst</h1><p>Dein Markt lief ${Math.max(1, Math.round(S.t - t))} Tage ohne dich.</p><table><tr><td>Verkauft</td><td>${kg(sum('sold') + sum('disc') - s)}</td></tr><tr><td>In der Tonne</td><td>${kg(sum('waste') - w)}</td></tr><tr><td>Kasse</td><td>${m >= 0 ? '+' : '−'}${eur(Math.abs(m))}</td></tr></table><button class="act" id="ok">Weiter</button>`);
  $('ok').onclick = closeCard;
}
function card(h) { $('card').innerHTML = h; $('overlay').hidden = false; $('overlay').scrollTop = 0; }
function closeCard() { $('overlay').hidden = true; }
let wake = null; async function stayAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch (e) { /* optional */ } }
function begin() { running = true; acc = 0; path = []; player.position.set(1, 0, 3); heading = Math.PI; lastWall = Date.now(); $('hud').hidden = $('bottom').hidden = false; closeCard(); stayAwake(); ui(); drawStock(); }
function startCard() {
  const old = load(), open = old && !old.S.over;
  card(`<h1>Fischmarkt Idle</h1><p>Deine Lieferkette läuft von allein. Landet der Fisch beim Kunden oder in der Tonne?</p>
  <ol><li>Tippe unten auf eine Station, deine Figur läuft hin.</li><li><b>45 Tage aufbauen:</b> bestellen, kühlen, Technik kaufen.</li><li><b>15 Tage halten:</b> Nur die zählen. Punkte = Fisch gerettet × Kunden versorgt.</li></ol>
  ${open ? '<button class="act" id="resume">Laufendes Spiel fortsetzen</button>' : ''}
  <label for="name">Teamname</label><input id="name" maxlength="24" autocomplete="off" placeholder="z. B. Die Heringe">
  <button class="act ${open ? 'alt' : ''}" id="start">${open ? 'Neuen Markt eröffnen' : 'Markt eröffnen'}</button>
  <p class="fine">Dauert 15 Minuten. Erfundenes Lehrszenario, keine Regeln für echte Lebensmittel. Der Spielstand bleibt nur auf deinem Gerät.</p>`);
  $('name').value = old?.team || '';
  $('start').onclick = () => { team = $('name').value.trim() || 'Team Hering'; S = E.create(SEED); ordered = false; begin(); save(); };
  if (open) $('resume').onclick = () => { S = old.S; team = old.team; ordered = old.ordered; begin(); const gap = (Date.now() - old.last) / 1000; if (gap > DAY) catchUp(gap); };
}
function finish() {
  running = false; save(); wake?.release?.().catch(() => {}); drawStock();
  const r = E.result(S), causes = [['Verdorben', sum('spoiled')], ['Im Zweifel weggeworfen, war noch gut', sum('doubt')], ['Datum abgelaufen, sonst noch gut', sum('date')]].sort((a, b) => b[1] - a[1]);
  const lesson = r.service < .75 ? 'Viele Kunden gingen leer aus. Eine leere Theke macht wenig Abfall, ist aber keine nachhaltige Lieferkette.'
    : r.saved < .88 ? 'Es kam mehr Fisch an, als du rechtzeitig verkaufen konntest. Mehr zu bestellen hilft nur, wenn auch Kühlung, Messung und Reihenfolge stimmen.'
    : r.score < 85 ? 'Solide! Bei Abfall oder Versorgung war noch Luft. Vergleicht, welche Technik andere Teams kombiniert haben.'
    : 'Stark! Messen, richtig sortieren und passend bestellen haben zusammengespielt.';
  card(`<p class="team" id="tn"></p><h1>Dein Ergebnis</h1><div class="score">${r.score.toLocaleString('de-DE', { minimumFractionDigits: 1 })}</div><p>von 100 Punkten</p>
  <table><tr><td>Fisch gerettet (Halten-Phase)</td><td>${pct(r.saved)}</td></tr><tr><td>Kunden versorgt (Halten-Phase)</td><td>${pct(r.service)}</td></tr><tr><td>Fisch gerettet im Aufbau</td><td>${pct(r.before)}</td></tr><tr><td>Kasse (zählt bei Gleichstand)</td><td>${eur(r.cash)}</td></tr></table>
  <h2>In der Tonne: ${kg(sum('waste'))}</h2><table>${causes.map(c => `<tr><td>${c[0]}</td><td>${kg(c[1])}</td></tr>`).join('')}</table>
  <h2>Was heißt das?</h2><p>${lesson}</p><p><b>Diskutiert:</b> Welche Investition hat allein wenig gebracht und erst mit einer anderen gewirkt?</p>
  <button class="act alt" id="again">Neues Spiel</button>`);
  $('tn').textContent = team;
  $('again').onclick = () => { try { localStorage.setItem(KEY, JSON.stringify({ S, team })); } catch (e) { /* egal */ } $('hud').hidden = $('bottom').hidden = true; startCard(); };
}
document.addEventListener('visibilitychange', () => { if (!running) return; if (document.hidden) save(); else stayAwake(); });
addEventListener('pagehide', () => { if (running) save(); });

/* ---------- Bild für Bild ---------- */
let uiT = 0, saveT = 0, lastWall = Date.now();
function frame(now) {
  requestAnimationFrame(frame); const wall = Date.now(), gap = Math.max(0, (wall - lastWall) / 1000); lastWall = wall;
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
  if (running) {
    if (gap > Math.max(8, DAY)) catchUp(gap); else show(advance(gap));
    walk(dt); if ((uiT += dt) > .2) { uiT = 0; ui(); drawStock(); } if ((saveT += dt) > 4) { saveT = 0; if (running) save(); }
  }
  if (!running) heading = Math.PI + Math.sin(now / 9000) * .5;
  const wide = innerHeight <= 520, sheetH = at && !wide ? $('sheet').offsetHeight : 0;
  W.update(dt, now, { at, heading, manual, moving, calm, covered: running && !wide ? (sheetH + 60 - $('hud').offsetHeight) / 2 : 0 });
}
const saved = load(); if (saved?.S.over) { S = saved.S; team = saved.team; finish(); } else startCard();   // Ergebnis übersteht Neuladen
requestAnimationFrame(frame);
window.Fischmarkt = { get state() { return S; }, get at() { return at; }, go, get pos() { return [player.position.x, player.position.z]; } };      // nur zum Testen
})();
