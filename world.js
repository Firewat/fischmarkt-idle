/* Fischmarkt Idle – 3D-Welt im Tuschestil. Alles entsteht aus Grundformen, keine fremden Modelle.
   Pro Bild: 1. Normalen + Farb-ID (für Linien), 2. Farbe mit harten Schatten, 3. Tuschelinien darüber, 4. Schilder. */
window.createWorld = function (canvas) {
'use strict';
const T = THREE, PI = Math.PI;
const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.outputColorSpace = T.SRGBColorSpace; renderer.autoClear = false;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, .2, 160);
const amb = new T.AmbientLight(0xbfe6e2, 1.95), sun = new T.DirectionalLight(0xfff1cf, 1.75); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 }); sun.shadow.normalBias = .05;
for (const l of [amb, sun]) { l.layers.enableAll(); scene.add(l); } scene.add(sun.target);

/* ---------- Material und Bausteine ---------- */
const K = { ink: 0x24343a, road: 0x54757a, walk: 0xb9c6b6, line: 0xf1efdf, cream: 0xefe8d0, sand: 0xd6c7a0, grey: 0xa9b3a8, dark: 0x3c5358, teal: 0x4fae9d, green: 0x6d9f63, yellow: 0xf2b83a, orange: 0xe5793c, red: 0xc8473d, ice: 0xbfe3e0, glass: 0x2f474d, wood: 0xb98a58, skin: 0xe9b693, sea: 0x3c9a9c, white: 0xffffff };
const tones = new T.DataTexture(new Uint8Array([0, 0, 0, 0, 25, 205, 205, 255]), 8, 1, T.RedFormat); tones.minFilter = tones.magFilter = T.NearestFilter; tones.needsUpdate = true;
const TOON = new T.MeshToonMaterial({ vertexColors: true, gradientMap: tones });
const tmpC = new T.Color();
function paint(geo, c) { tmpC.setHex(c); const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = tmpC.r; a[i * 3 + 1] = tmpC.g; a[i * 3 + 2] = tmpC.b; } geo.setAttribute('color', new T.BufferAttribute(a, 3)); return geo; }
function add(geo, c, x, y, z, p) { const m = new T.Mesh(paint(geo, c), TOON); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; }
const box = (w, h, d, c, x, y, z, p) => add(new T.BoxGeometry(w, h, d), c, x, y, z, p);
const cyl = (a, b, h, c, x, y, z, p, n = 14) => add(new T.CylinderGeometry(a, b, h, n), c, x, y, z, p);
const ball = (r, c, x, y, z, p, sx = 1, sy = 1, sz = 1) => { const m = add(new T.SphereGeometry(r, 14, 10), c, x, y, z, p); m.scale.set(sx, sy, sz); return m; };
const grp = (x = 0, y = 0, z = 0, p = scene, ry = 0) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g); return g; };
// Fasst alle Teile einer Gruppe zu einem Netz zusammen: wenige Zeichenaufrufe, läuft flüssig auf dem Handy.
function bake(root) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), pos = [], nor = [], colr = [], gone = [], v = new T.Vector3(), m4 = new T.Matrix4(), m3 = new T.Matrix3();
  root.traverse(o => {
    if (!o.isMesh || o.material !== TOON || o.userData.live) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; m4.multiplyMatrices(inv, o.matrixWorld); m3.getNormalMatrix(m4);
    for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m4); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(m3).normalize(); nor.push(v.x, v.y, v.z); }
    colr.push(...g.attributes.color.array); gone.push(o);
  });
  for (const o of gone) { o.parent.remove(o); o.geometry.dispose(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(colr, 3));
  const m = new T.Mesh(g, TOON); m.castShadow = m.receiveShadow = true; root.add(m); return root;
}
const FONT = '"Dela Gothic One","Arial Black",system-ui,sans-serif', texts = {};
function textTex(text, bg, fg, pad = 30) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), f = '56px ' + FONT; x.font = f; c.width = Math.ceil(x.measureText(text).width) + pad * 2; c.height = 96;
  x.font = f; x.fillStyle = bg; x.fillRect(0, 0, c.width, 96); x.lineWidth = 9; x.strokeStyle = '#24343a'; x.strokeRect(4, 4, c.width - 8, 88); x.fillStyle = fg; x.textBaseline = 'middle'; x.fillText(text, pad, 50);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return { t, r: c.width / 96 };
}
function label(text, bg = '#efe8d0', h = .4, keep = true) {
  let t = texts[text + bg]; if (!t) { const q = textTex(text, bg, bg === '#c8473d' || bg === '#2f7d70' ? '#fff' : '#24343a'); t = { m: new T.SpriteMaterial({ map: q.t, depthTest: false }), r: q.r }; if (keep) texts[text + bg] = t; }
  const s = new T.Sprite(t.m); s.scale.set(h * t.r, h, 1); s.layers.set(1); return s;
}
function sign(text, h, bg, fg, x, y, z, p, ry = 0) { const q = textTex(text, bg, fg), m = new T.Mesh(new T.PlaneGeometry(h * q.r, h), new T.MeshBasicMaterial({ map: q.t })); m.position.set(x, y, z); m.rotation.y = ry; m.layers.set(2); p.add(m); return m; }

/* ---------- Himmel ---------- */
const sky = new T.Mesh(new T.SphereGeometry(120, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float f(vec2 p){return n(p)*.52+n(p*2.1+7.)*.27+n(p*4.7+3.)*.14+n(p*10.)*.07;}
  void main(){vec3 k=normalize(d);vec2 p=k.xz/(max(k.y,0.)+.32);p=mat2(.8,.6,-.6,.8)*p;p=vec2(p.x*.75+t*.004,p.y*2.3);float a=f(p+f(p*1.6)*.9);
  vec3 c=mix(vec3(.17,.56,.55),vec3(.09,.42,.44),smoothstep(0.,.9,k.y));c=mix(c,vec3(.26,.68,.62),step(.55,a));c=mix(c,vec3(.45,.80,.70),step(.635,a));
  c=mix(vec3(.45,.78,.72),c,smoothstep(-.02,.16,k.y));gl_FragColor=vec4(c,1.);}` }));
sky.layers.set(2); sky.renderOrder = -1; scene.add(sky);

/* ---------- Feste Umgebung ---------- */
const town = grp();
box(15.6, .5, 26, K.road, 0, -.25, 1, town); box(150, .1, 90, K.sea, 0, -.8, -56, town); box(150, .3, 60, K.walk, 0, -.2, 44, town); box(40, .3, 26, K.walk, 27.8, -.2, 1, town); box(40, .3, 26, K.walk, -27.8, -.2, 1, town);
for (const s of [-1, 1]) { box(1.3, .16, 26, K.walk, s * 7.2, .02, 1, town); for (let z = -11; z < 14; z += 2.6) box(1.3, .02, .05, K.dark, s * 7.2, .11, z, town); }
box(15.6, .35, .5, K.cream, 0, .05, -12.1, town); for (let x = -7; x <= 7; x += 2.8) { cyl(.16, .2, .55, K.ink, x, .4, -12.1, town); box(.5, .7, .3, K.ink, x + 1.4, -.35, -12.45, town); }
for (let i = 0; i < 6; i++) box(.55, .015, 2.2, K.line, -2.6 + i * 1.05, .008, 11.6, town);                       // Zebrastreifen
for (let z = -9; z < 5; z += 2.4) box(.14, .015, 1.3, K.line, 2.5, .008, z, town);
for (const [x, z, s] of [[-.4, 3, 1], [3.6, -6, .8], [-3.4, 9, .7]]) { box(.9 * s, .015, .6 * s, K.dark, x, .008, z, town); for (let i = 0; i < 4; i++) box(.05, .02, .5 * s, K.grey, x - .3 * s + i * .2 * s, .012, z, town); }
function house(x, z, w, h, d, c, ry, o = {}) {                                                                    // Vorderseite zeigt nach +z
  const g = grp(x, 0, z, town, ry); box(w, h, d, c, 0, h / 2, 0, g); box(w + .25, .22, d + .25, o.trim || K.grey, 0, h + .05, 0, g); box(w + .06, .35, d + .06, K.dark, 0, .17, 0, g);
  const n = Math.max(1, Math.floor(w / 1.7)); for (let f = o.shop ? 1 : 0; f < Math.floor(h / 2.3); f++) for (let i = 0; i < n; i++) { const wx = (i - (n - 1) / 2) * (w / n), wy = 1.35 + f * 2.2; box(1, 1.05, .08, K.cream, wx, wy, d / 2 + .02, g); box(.4, .85, .1, K.glass, wx - .22, wy, d / 2 + .03, g); box(.4, .85, .1, K.glass, wx + .22, wy, d / 2 + .03, g); if ((i + f + (x | 0)) % 3 === 0) { box(.7, .5, .35, K.cream, wx, wy - .85, d / 2 + .2, g); cyl(.17, .17, .04, K.dark, wx, wy - .85, d / 2 + .39, g).rotation.x = PI / 2; } }
  if (o.shop) { box(w * .8, 1.5, .1, K.glass, 0, 1.05, d / 2 + .02, g); for (let i = 0; i < 6; i++) box(.07, 1.5, .12, K.grey, (i - 2.5) * w * .15, 1.05, d / 2 + .04, g); for (let i = 0; i < 8; i++) box(w / 8, .08, .9, i % 2 ? K.cream : o.shop, (i - 3.5) * w / 8, 2.05, d / 2 + .45, g).rotation.x = .25; }
  if (o.tank) { for (const a of [-.6, .6]) for (const b of [-.6, .6]) box(.1, 1, .1, K.dark, a, h + .6, b, g); cyl(1, 1, 1.4, K.green, 0, h + 1.8, 0, g, 18); cyl(1.05, 1.05, .1, K.dark, 0, h + 1.5, 0, g, 18); cyl(.2, 1.05, .35, K.green, 0, h + 2.65, 0, g, 18); }
  if (o.roof) { const r = add(new T.CylinderGeometry(.01, d * .72, 1.5, 4), o.roof, 0, h + .85, 0, g); r.rotation.y = PI / 4; r.scale.set(w / d, 1, 1); }
  if (o.sign) { box(.3, 2, .9, K.yellow, w / 2 - .2, h * .6, d / 2 + .5, g); sign(o.sign, .62, '#f2b83a', '#24343a', 0, 2.75, d / 2 + .12, g); }
  cyl(.03, .03, 1.5, K.ink, w * .3, h + .8, -d * .2, g, 5); box(.9, .03, .03, K.ink, w * .3, h + 1.4, -d * .2, g); box(.6, .03, .03, K.ink, w * .3, h + 1.2, -d * .2, g); return g;
}
house(-10.6, -7.2, 5, 5.2, 5, K.cream, PI / 2, { tank: 1 }); house(-10.4, -1.5, 5, 3.6, 4.6, K.sand, PI / 2, { shop: K.teal, sign: 'EIS' }); house(-10.8, 4.4, 5.4, 6.8, 5, K.grey, PI / 2); house(-10.3, 10.6, 5.4, 4.6, 4.4, K.cream, PI / 2, { shop: K.red, sign: 'NETZE' });
house(10.8, -7.6, 5.4, 6.6, 5, K.grey, -PI / 2, { trim: K.cream }); house(10.5, -1.6, 5, 4.4, 4.6, K.cream, -PI / 2, { shop: K.yellow, sign: 'KIOSK' }); house(10.7, 4.6, 5.6, 5.6, 5, K.sand, -PI / 2, { tank: 1 }); house(10.5, 10.8, 5, 7.4, 4.6, K.cream, -PI / 2);
house(-7.4, 21.5, 6, 5.4, 5, K.sand, PI, { shop: K.teal, sign: 'BÄCKEREI' }); house(-.6, 22.4, 6, 7.6, 5, K.cream, PI, { tank: 1 }); house(6, 21.6, 5.6, 4.6, 5, K.grey, PI, { shop: K.red, sign: 'APOTHEKE' }); house(13, 23, 6, 8.4, 5, K.sand, PI); house(-15, 23, 7, 7.4, 5, K.grey, PI);
house(-19, -4, 6, 9, 6, K.sand, PI / 2, { tank: 1 }); house(19, 1, 6, 10, 6, K.grey, -PI / 2); house(18, -9, 5, 7.6, 5, K.cream, -PI / 2, { roof: K.red }); house(-18, 9, 6, 9.6, 6, K.cream, PI / 2);
// Hügel, Leuchtturm und Mole am Horizont
for (const [x, z, r, c] of [[-44, -70, 22, 0x5d9a78], [-16, -82, 26, 0x6ea686], [38, -76, 26, 0x5d9a78], [64, -60, 20, 0x6ea686]]) ball(r, c, x, -r * .62, z, town, 1.5, .9, 1);
box(18, .9, 2, K.grey, 17, -.5, -27, town); cyl(.8, 1.15, 5.4, K.cream, 10.5, 2.6, -27, town); cyl(.99, 1.06, 1, K.red, 10.5, 1.8, -27, town); cyl(.86, .93, .9, K.red, 10.5, 3.9, -27, town); cyl(.55, .55, .8, K.yellow, 10.5, 5.7, -27, town); cyl(.05, .8, .6, K.red, 10.5, 6.4, -27, town);
// Masten mit durchhängenden Leitungen
const poles = [[-6.7, -10.5], [-6.7, 2.6], [-6.7, 13.4], [6.8, -4.6], [6.8, 8.6]];
for (const [x, z] of poles) { cyl(.1, .14, 7, K.grey, x, 3.5, z, town, 8); for (const y of [6.1, 6.6]) box(1.7, .1, .1, K.ink, x, y, z, town); cyl(.22, .22, .7, K.dark, x + .3, 5.2, z, town, 10); for (const a of [-.7, 0, .7]) cyl(.05, .05, .16, K.cream, x + a, 6.74, z, town, 6); box(.03, .5, .32, K.yellow, x + .13, 1.7, z, town); }
const wire = (a, b, s = .9) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), M = A.clone().lerp(B, .5); M.y -= s * 2; add(new T.TubeGeometry(new T.QuadraticBezierCurve3(A, M, B), 14, .018, 3), K.ink, 0, 0, 0, town); };
for (const a of [-.7, 0, .7]) { wire([-6.7 + a, 6.8, -10.5], [-6.7 + a, 6.8, 2.6]); wire([-6.7 + a, 6.8, 2.6], [-6.7 + a, 6.8, 13.4]); wire([6.8 + a, 6.8, -4.6], [6.8 + a, 6.8, 8.6]); } wire([-6.7, 6.2, 2.6], [6.8, 6.2, -4.6], .7); wire([-6.7, 6.2, 13.4], [6.8, 6.2, 8.6], .7);
// Straßenkram: Verkehrsspiegel, Automat, Hütchen, Bojen, Briefkasten, Kisten, Pflanzen
cyl(.06, .06, 3, K.orange, 6.2, 1.5, 4.4, town, 8); cyl(.62, .62, .1, K.orange, 6.1, 3, 4.4, town, 20).rotation.z = PI / 2; cyl(.52, .52, .12, K.ice, 6.08, 3, 4.4, town, 20).rotation.z = PI / 2;
const vend = grp(-6.9, 0, .4, town, PI / 2); box(1, 1.9, .75, K.red, 0, 1.05, 0, vend); box(.75, .95, .05, K.ice, 0, 1.4, .38, vend); for (let i = 0; i < 9; i++) cyl(.07, .07, .2, [K.yellow, K.teal, K.orange][i % 3], -.24 + (i % 3) * .24, 1.12 + Math.floor(i / 3) * .3, .42, vend, 8); box(.6, .2, .05, K.ink, 0, .5, .38, vend);
box(.55, 1.15, .5, K.yellow, 6.9, .7, -9.4, town); box(.06, .12, .36, K.ink, 6.6, 1, -9.4, town);
for (const [x, z] of [[-5.9, 6.4], [-5.4, 8.8], [4.2, -10.6], [5.4, 9.6]]) { box(.42, .05, .42, K.ink, x, .03, z, town); cyl(.05, .17, .55, K.orange, x, .32, z, town, 10); cyl(.1, .13, .12, K.line, x, .34, z, town, 10); }
for (const [x, y, z] of [[5.4, .3, -9.6], [5.4, .85, -9.5], [6.1, .3, -8.7]]) { box(.9, .5, .7, K.wood, x, y, z, town); box(.92, .06, .72, K.sand, x, y + .1, z, town); }
for (const [x, z, c] of [[-6, -9, K.red], [-5.5, -8.4, K.orange], [4.9, -11, K.yellow]]) ball(.3, c, x, .3, z, town);
for (const [x, z] of [[-7.1, 5.4], [7.2, 1.2], [7.2, 12.4], [-7.1, -4.6]]) { cyl(.3, .22, .45, K.orange, x, .3, z, town, 10); for (let i = 0; i < 5; i++) ball(.28, i % 2 ? K.green : 0x4f8a5b, x + Math.cos(i * 1.3) * .2, .75 + (i % 3) * .2, z + Math.sin(i * 1.3) * .2, town); }

/* ---------- Stationen ---------- */
const ST = {}, clickable = [];
function station(id, name, x, z, sx, sz, face, ly) {
  const g = grp(x, 0, z); g.userData.id = id; const l = label(name, '#f2b83a', .42); l.position.set(0, ly, 0); g.add(l);
  const ring = add(new T.TorusGeometry(.62, .055, 6, 28), K.yellow, sx, .04, sz, scene); ring.rotation.x = PI / 2; ring.castShadow = false; ST[id] = { x: sx, z: sz, face, ring, label: l }; clickable.push(g); return g;
}
const hafen = station('hafen', 'Hafen', 1, -11.4, 1, -9.6, PI, 2.5);
box(2.6, .85, .7, K.wood, 0, .43, 0, hafen); box(2.8, .1, .9, K.cream, 0, .9, 0, hafen); for (let i = 0; i < 5; i++) box(.05, .85, .72, K.dark, -1.2 + i * .6, .43, .01, hafen); box(.6, .5, .1, K.ink, -.7, 1.2, 0, hafen); box(.5, .38, .12, K.ice, -.7, 1.2, .01, hafen); box(.5, .28, .4, K.yellow, .7, 1.08, 0, hafen);
const kuehl = station('kuehl', 'Kühlhaus', -3.2, -4.2, .8, -4.2, -PI / 2, 3.5);
box(4.6, .14, 4.6, K.ice, 0, .07, 0, kuehl); box(4.6, 2.5, .16, K.teal, 0, 1.25, -2.3, kuehl); box(4.6, 1, .16, K.teal, 0, .5, 2.3, kuehl); box(.16, 2.9, 4.6, K.teal, -2.3, 1.45, 0, kuehl); for (let i = 0; i < 9; i++) box(.05, 2.9, .06, 0x3d9384, -2.2, 1.45, -2.05 + i * .51, kuehl);
box(.3, .25, 4.9, K.cream, -2.3, 2.95, 0, kuehl); sign('KÜHLHAUS', .62, '#efe8d0', '#24343a', -2.19, 2.45, 0, kuehl, PI / 2);
for (let r = 0; r < 4; r++) box(.98, .16 + r * .4, 4.4, r % 2 ? K.sand : K.cream, 1.25 - r * .98, .14 + (.16 + r * .4) / 2, 0, kuehl);
box(.14, 2.9, .14, K.dark, 2.2, 1.45, -2.2, kuehl); const lampOk = ball(.2, 0x5fd08a, 2.2, 3, -2.2, kuehl), lampBad = ball(.24, K.red, 2.2, 3, -2.2, kuehl); lampOk.userData.live = lampBad.userData.live = true;
const buero = station('buero', 'Büro', 5, 1.6, 2, 1.6, PI / 2, 3.6);
box(2.6, 2.5, 3.4, K.cream, 0, 1.25, 0, buero); box(3, .2, 3.8, K.red, 0, 2.6, 0, buero); box(.08, 1.7, .85, K.teal, -1.31, .85, -.9, buero); box(.1, .1, .1, K.yellow, -1.36, .85, -.6, buero); box(.08, 1.1, 1.5, K.dark, -1.31, 1.35, .65, buero); box(.1, .9, .6, K.ice, -1.32, 1.35, .3, buero); box(.1, .9, .6, K.ice, -1.32, 1.35, 1, buero); sign('BÜRO', .5, '#c8473d', '#fff', -1.37, 2.2, .1, buero, -PI / 2); box(.5, .4, .7, K.grey, .4, 2.9, -.8, buero);
const theke = station('theke', 'Theke', 0, 7.4, 1, 5.5, 0, 3.75);
box(5.8, .9, .9, K.teal, 0, .45, 0, theke); box(6, .12, 1.15, K.ice, 0, .98, 0, theke); for (let i = 0; i < 7; i++) box(.06, .9, .92, K.dark, -2.85 + i * .95, .45, .01, theke);
for (const x of [-2.9, 2.9]) for (const z of [-.45, .8]) cyl(.06, .06, 3.2, K.wood, x, 1.6, z, theke, 8);
for (let i = 0; i < 10; i++) { const a = box(.62, .08, 1.9, i % 2 ? K.cream : K.red, -2.79 + i * .62, 3.25, .25, theke); a.rotation.x = .16; box(.62, .3, .05, i % 2 ? K.cream : K.red, -2.79 + i * .62, 2.95, 1.18, theke); }
box(2.4, .6, .1, K.cream, 0, 3.75, .3, theke); sign('FRISCHER FISCH', .46, '#efe8d0', '#24343a', 0, 3.72, .36, theke);
box(.45, .35, .35, K.yellow, -2.3, 1.2, -.1, theke); box(.3, .16, .1, K.ink, -2.3, 1.45, -.1, theke);
const bin = grp(-2.7, 0, -.75); cyl(.8, .68, 1, K.grey, 0, .5, 0, bin, 18); cyl(.84, .84, .1, K.dark, 0, 1, 0, bin, 18); box(.5, .4, .06, K.red, .5, .55, .52, bin).rotation.y = .75;
function ship(boat, hull, roof) { box(5, .9, 1.9, hull, 0, .3, 0, boat); box(5.2, .2, 2.1, K.cream, 0, .8, 0, boat); box(1.5, 1.4, 1.4, K.cream, 1, 1.6, 0, boat); box(1.7, .12, 1.6, roof, 1, 2.35, 0, boat); for (const x of [.65, 1.35]) box(.45, .5, 1.45, K.glass, x, 1.75, 0, boat); cyl(.05, .07, 3.4, K.wood, -1, 2.5, 0, boat, 8); cyl(.04, .04, 2.4, K.wood, -1.7, 2.9, 0, boat, 6).rotation.z = 1; for (const x of [-1.8, -.4]) ball(.28, K.orange, x, .3, 1, boat); return bake(boat); }
const boat = ship(grp(-2.6, -.55, -16.4), K.red, K.teal);
const truck = grp(-3.4, 0, -10.6); box(1.6, 1.4, 2, K.cream, 0, 1.05, -.5, truck); box(1.64, .25, 2.02, K.teal, 0, 1.05, -.5, truck); box(1.5, 1, .9, K.yellow, 0, .85, 1, truck); box(1.25, .42, .05, K.glass, 0, 1.08, 1.46, truck); for (const x of [-.5, .5]) box(.25, .16, .05, K.line, x, .55, 1.46, truck); for (const x of [-.75, .75]) for (const z of [-1, .95]) cyl(.32, .32, .22, K.ink, x, .32, z, truck).rotation.z = PI / 2; bake(truck);
for (const g of [hafen, kuehl, buero, theke, bin]) bake(g); bake(town);
const gulls = [0, 1, 2].map(i => { const g = grp(); ball(.16, K.white, 0, 0, 0, g, .8, .8, 1.7); ball(.1, K.white, 0, .1, .28, g); cyl(0, .04, .16, K.orange, 0, .1, .42, g, 5).rotation.x = PI / 2; bake(g); g.wings = [-1, 1].map(s => { const w = grp(0, .05, 0, g); box(.62, .03, .22, i % 2 ? K.grey : K.cream, s * .36, 0, 0, w); return w; }); return g; });
const foam = []; for (let i = 0; i < 16; i++) { const f = box(1.2 + (i % 4) * .7, .03, .07, 0x9fdcd0, (i * 7.3) % 40 - 20, -.73, -14 - (i * 5.1) % 26, scene); f.castShadow = false; foam.push(f); }

/* ---------- Figuren ---------- */
function person(coat, o = {}) {
  const g = grp(), b = grp(0, 0, 0, g); cyl(.2, o.long ? .36 : .29, o.long ? .86 : .62, coat, 0, o.long ? .92 : 1.02, 0, b, 12); cyl(.13, .2, .1, o.collar || K.cream, 0, 1.38, 0, b, 12); ball(.215, K.skin, 0, 1.57, .01, b, 1, 1.05, 1);
  ball(.235, o.hair || K.ink, 0, 1.61, -.045, b, 1, 1, .98); for (const x of [-.08, .08]) ball(.022, K.ink, x, 1.57, .215, b);
  if (o.hat) { ball(.272, o.hat, 0, 1.69, -.045, b, 1, .78, 1); cyl(.285, .285, .1, K.cream, 0, 1.69, -.045, b, 18); }
  if (o.bag) { box(.44, .36, .2, K.red, .1, .95, -.36, b); box(.46, .1, .22, 0xa93a32, .1, 1.1, -.36, b); box(.2, .1, .02, K.cream, .07, .92, -.47, b); box(.07, .14, .02, K.cream, .21, .92, -.47, b); const s = box(.07, .75, .5, 0x8c5a3c, -.02, 1.14, -.02, b); s.rotation.z = .62; }
  bake(b); const limb = (x, y, f) => { const l = grp(x, y, 0, g); f(l); return bake(l); };
  g.legs = [-.11, .11].map(x => limb(x, .56, l => { box(.15, .42, .17, o.legs || K.ink, 0, -.2, 0, l); box(.18, .13, .3, o.shoes || K.cream, 0, -.46, .05, l); box(.19, .05, .31, o.sole || K.teal, 0, -.535, .05, l); }));
  g.arms = [-1, 1].map(s => limb(s * .25, 1.27, l => { const a = box(.13, .5, .15, coat, s * .03, -.22, 0, l); a.rotation.z = s * .1; ball(.075, K.skin, s * .06, -.5, 0, l); })); return g;
}
function stride(g, t, k) { const a = Math.sin(t) * .7 * k; g.legs[0].rotation.x = a; g.legs[1].rotation.x = -a; g.arms[0].rotation.x = -a * .8; g.arms[1].rotation.x = a * .8; }
const player = person(K.yellow, { long: 1, hat: K.dark, bag: 1, shoes: K.teal, sole: K.cream }); player.position.set(1, 0, 3);

/* ---------- Gekaufte Technik ---------- */
const props = { iot: grp(-5.3, 3, -6.2), nose: grp(-.75, 0, -2.5), fefo: grp(-3.2, 2.9, -2.2), tech: person(0x7d6bb0, { hat: K.orange }), ai: grp(3.4, 0, -11), auto: grp(-2.1, 1.75, 7.3) };
cyl(.04, .04, .9, K.ink, 0, .45, 0, props.iot, 6); ball(.18, K.yellow, 0, .95, 0, props.iot); for (const r of [.35, .55]) add(new T.TorusGeometry(r, .03, 5, 14, 1.4), K.yellow, 0, .95, 0, props.iot).rotation.z = .87;
box(.5, .8, .4, K.orange, 0, .4, 0, props.nose); box(.34, .22, .05, K.ice, 0, .62, .2, props.nose); const nn = cyl(.05, .17, .4, K.skin, 0, .95, .1, props.nose, 10); nn.rotation.x = .5; props.nose.rotation.y = PI / 2;
props.fefo.add(label('FEFO', '#2f7d70', .36)); props.auto.add(label('RABATT', '#c8473d', .36)); props.tech.position.set(-.5, 0, -6.4); props.tech.rotation.y = -1.2;
box(.62, .75, .45, K.teal, 0, .62, 0, props.ai); box(.54, .42, .42, K.cream, 0, 1.28, 0, props.ai); box(.42, .22, .03, K.glass, 0, 1.3, .21, props.ai); for (const x of [-.1, .1]) box(.06, .09, .03, K.ice, x, 1.3, .225, props.ai); cyl(.02, .02, .3, K.ink, 0, 1.6, 0, props.ai, 5); ball(.07, K.red, 0, 1.77, 0, props.ai);
for (const k of ['iot', 'nose', 'ai']) bake(props[k]); for (const k in props) props[k].visible = false;

/* ---------- Die Stadt wächst mit den Ausbaustufen ---------- */
const PIER = { x: 4.7 }, AT = [2, 4, 6, 8, 11, 14, 17, 20, 24, 28, 32], stages = { fleet: [], store: [], shop: [] }, reached = { fleet: 0, store: 0, shop: 0 }, popping = [];
const grown = (k, x, y, z, ry, f) => { const g = grp(x, y, z, scene, ry); f(g); bake(g); g.visible = false; stages[k].push(g); return g; };
const extraBoats = []; const more = (x, z, ry, a, b) => { const g = grp(x, -.55, z, scene, ry); ship(g, a, b); g.visible = false; stages.fleet.push(g); extraBoats.push(g); };
more(-9.5, -18.5, .2, K.teal, K.yellow);
const pier = grown('fleet', PIER.x, 0, -18, 0, g => { box(2.3, .12, 12.6, K.wood, 0, .2, 0, g); for (let i = 0; i < 14; i++) box(2.3, .02, .05, K.dark, 0, .27, -5.9 + i * .9, g); for (const z of [-5.6, -1.8, 2, 5.4]) for (const x of [-1.1, 1.1]) { cyl(.12, .14, 1.9, K.dark, x, -.15, z, g, 8); cyl(.15, .15, .08, K.cream, x, .82, z, g, 8); } box(1, .5, .7, K.wood, .5, .5, -5.2, g); ball(.26, K.orange, -.6, .5, -5.3, g); });
more(7.4, -15.6, PI / 2, K.yellow, K.red); more(1.9, -20.4, PI / 2, 0x5b8fa8, K.cream); more(7.4, -21.6, PI / 2, K.green, K.orange); more(-5.5, -23.5, -.1, K.orange, K.teal);
grown('fleet', -16, -.6, -36, .08, g => { box(22, 2.6, 5, K.dark, 0, 1, 0, g); box(22.4, .5, 5.2, K.red, 0, .1, 0, g); box(3.4, 5, 4.2, K.cream, 8, 4.4, 0, g); box(3.6, .7, 4.4, K.glass, 8, 5.7, 0, g); cyl(.6, .7, 2.2, K.red, 8.4, 7.9, 0, g); for (let i = 0; i < 5; i++) for (let j = 0; j < 2 + i % 2; j++) box(2.8, 1.4, 4, [K.teal, K.orange, K.yellow, K.cream][(i + j) % 4], -8.6 + i * 3.1, 3 + j * 1.42, 0, g); });
more(12.5, -19, .4, K.red, K.cream); more(-14, -24, .1, K.yellow, K.teal);
// Kühlcontainer, danach Kühltürme
const tints = [K.teal, K.cream, K.yellow, K.ice, K.orange, K.teal];
for (let i = 0; i < 6; i++) grown('store', 5.5, Math.floor(i / 2) * 1.42, i % 2 ? -3.6 : -6.6, 0, g => { box(1.6, 1.38, 2.7, tints[i], 0, .7, 0, g); for (let j = 0; j < 8; j++) box(.05, 1.2, .1, K.dark, -.81, .7, -1.15 + j * .33, g); box(.06, .7, .7, K.grey, -.84, .75, .75, g); cyl(.24, .24, .06, K.ink, -.88, .75, .75, g).rotation.z = PI / 2; });
for (const x of [-1, 1]) grown('store', x * 9.3, 0, -11.2, 0, g => { cyl(1.3, 1.3, 8, K.ice, 0, 4, 0, g, 18); cyl(1.36, 1.36, .5, K.teal, 0, 6.6, 0, g, 18); cyl(1.36, 1.36, .5, K.teal, 0, 2.2, 0, g, 18); cyl(.1, 1.36, .7, K.cream, 0, 8.3, 0, g, 18); });
// Filialen: erst die Läden an der Straße, danach Hochhäuser
[[-1, -1.5], [1, -1.6], [-1, 10.6], [1, 10.8], [-1, 4.4], [1, 4.6], [-1, -7.2], [1, -7.6]].forEach(([k, z], i) => grown('shop', k * 7.25, 0, z, 0, g => {
  box(1.1, .12, .14, K.ink, k * .1, 4.55, 0, g); box(.95, 1.5, .16, K.red, 0, 3.7, 0, g); for (const f of [1, -1]) sign('FISCH', .3, '#f2b83a', '#24343a', 0, 4.1, f * .1, g, f > 0 ? 0 : PI); for (const f of [1, -1]) sign(String(i + 2), .55, '#efe8d0', '#24343a', 0, 3.5, f * .1, g, f > 0 ? 0 : PI);
  box(.75, .7, 2, K.teal, k * .1, .45, 0, g); box(.85, .1, 2.1, K.ice, k * .1, .85, 0, g); for (let j = 0; j < 4; j++) ball(.16, 0x9db9bd, k * .1, .98, -.7 + j * .46, g, 1.5, .6, .8); for (let j = 0; j < 6; j++) box(1.1, .07, .38, j % 2 ? K.cream : K.red, -k * .02, 2.15, -.95 + j * .38, g); for (const f of [-.95, .95]) cyl(.04, .04, 2, K.wood, -k * .35, 1.15, f, g, 6); }));
for (const [x, z, h] of [[-9, 33, 17], [3, 36, 24], [-22, 14, 20]]) grown('shop', x, 0, z, 0, g => { box(6, h, 6, K.teal, 0, h / 2, 0, g); for (let y = 2; y < h - 1; y += 2) { box(6.1, 1, 5, K.glass, 0, y, 0, g); box(5, 1, 6.1, K.glass, 0, y, 0, g); } box(6.5, .5, 6.5, K.cream, 0, h, 0, g); ball(1.3, K.orange, 0, h + 1.9, 0, g, 1.7, .9, .6); cyl(.05, .95, 1.2, K.orange, 2.5, h + 1.9, 0, g, 4).rotation.z = PI / 2; });
function grow(lv) {                                         // zeigt alles, was die Stufen freischalten
  let fresh = false; for (const k in stages) { const n = AT.filter(a => lv[k] >= a).length; while (reached[k] < Math.min(n, stages[k].length)) { const g = stages[k][reached[k]++]; g.visible = true; g.scale.setScalar(.01); popping.push({ g, t: 0 }); fresh = true; } while (reached[k] > n) stages[k][--reached[k]].visible = false; }
  return fresh;
}
const pierOpen = () => reached.fleet > 1, blocks = () => [[5.5, -6.6, .8, 1.35], [5.5, -3.6, .8, 1.35]].slice(0, reached.store);

/* ---------- Kisten und Fische ---------- */
const MAX = 60, dummy = new T.Object3D(), color = new T.Color();
const inst = (geo, n) => { const m = new T.InstancedMesh(paint(geo, K.white), TOON, n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; for (let i = 0; i < n; i++) m.setColorAt(i, color); scene.add(m); return m; };
const bodyGeo = () => { const g = new T.SphereGeometry(.25, 10, 7); g.scale(.6, .5, 1.3); return g; }, tailGeo = () => { const g = new T.ConeGeometry(.17, .24, 4); g.scale(.5, 1, 1); g.rotateX(PI / 2); g.translate(0, 0, -.4); return g; };
const crates = inst(new T.BoxGeometry(.78, .32, .78), MAX), fishes = inst(bodyGeo(), MAX), tails = inst(tailGeo(), MAX), dead = inst(bodyGeo(), 150), deadT = inst(tailGeo(), 150), show = inst(bodyGeo(), 8), showT = inst(tailGeo(), 8);
function setI(m, i, x, y, z, ry, c) { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, color.setHex(c)); }
const flush = l => { for (const m of l) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } };
let binLabel = null, binN = -1;
function drawStock(S, fresh, binText) {                     // fresh: je sichtbarer Kiste die Resttage oder null
  const n = Math.min(MAX, fresh.length), w = Math.min(150, Math.round(14 * Math.log2(1 + S.sum.waste / 60)));
  for (let i = 0; i < n; i++) {
    const e = fresh[i], f = e === null ? 0x9db9bd : e > 3 ? 0x58b36f : e > 1.3 ? 0xf2b83a : 0xc8473d, k = i % 20, r = Math.floor(k / 5), x = -1.95 - r * .98, z = -5.96 + (k % 5) * .88, y = .47 + r * .4 + Math.floor(i / 20) * .5;
    setI(crates, i, x, y, z, 0, e === null ? K.wood : f); setI(fishes, i, x, y + .22, z, .35, e === null ? f : 0xcfe0dc); setI(tails, i, x, y + .22, z, .35, e === null ? f : 0xcfe0dc);
  }
  for (let i = 0; i < w; i++) { const l = Math.floor(i / 20), a = i * 2.4, r = .66 * Math.sqrt((i % 20) / 20) * (1 - l * .1), y = 1.02 + l * .24; setI(dead, i, -2.7 + Math.cos(a) * r, y, -.75 + Math.sin(a) * r, a, 0x9aa57c); setI(deadT, i, -2.7 + Math.cos(a) * r, y, -.75 + Math.sin(a) * r, a, 0x7d8a63); }
  const c = Math.min(8, n); for (let i = 0; i < c; i++) { setI(show, i, -1.6 + i * .52, 1.14, 7.4, .3, 0x9db9bd); setI(showT, i, -1.6 + i * .52, 1.14, 7.4, .3, 0x9db9bd); }
  crates.count = fishes.count = tails.count = n; dead.count = deadT.count = w; show.count = showT.count = c; flush([crates, fishes, tails, dead, deadT, show, showT]);
  if (binText !== binN) { binN = binText; if (binLabel) { bin.remove(binLabel); binLabel.material.map.dispose(); binLabel.material.dispose(); } binLabel = label(binText, '#c8473d', .34, false); binLabel.position.y = 1.75 + Math.min(1.7, w / 85); bin.add(binLabel); }
  for (const k in props) props[k].visible = !!S.up[k]; lampBad.visible = S.fault; lampOk.visible = !S.fault;
}

/* ---------- Kundschaft und Effekte ---------- */
const guests = [], floats = [], flying = [], coats = [K.orange, 0x5b8fa8, K.green, 0xa8658f, K.cream, 0x6f7f86]; let gi = 0, truckT = 9;
const loneFish = c => { const g = grp(); add(bodyGeo(), c, 0, 0, 0, g); add(tailGeo(), c, 0, 0, 0, g); return bake(g); };
function guest(kind) {
  let g = guests.find(x => !x.on);
  if (!g) { if (guests.length > 7) return; const i = guests.length; g = { m: person(coats[i % 6], { long: i % 2, hair: [K.ink, 0x6b4632, 0xb98a58, 0xa9b3a8][i % 4], hat: i % 3 === 2 ? K.teal : 0 }), fish: loneFish(0x9db9bd) }; g.m.add(g.fish); g.fish.position.set(.3, .85, .3); guests.push(g); }
  Object.assign(g, { on: true, done: false, t: 0, kind, x: -2 + (gi++ % 5) }); g.m.visible = true; g.fish.visible = false;
}
const near = (x, z) => Math.hypot(x - camera.position.x, z - camera.position.z);
function float(text, tone, x, y, z) { if (floats.length > 7 || near(x, z) < 5) return; const s = label(text, tone === 'bad' ? '#c8473d' : tone === 'sale' ? '#f2b83a' : '#2f7d70', .34); s.position.set(x, y, z); scene.add(s); floats.push({ s, t: 0 }); }
function fly(from, to) { if (flying.length > 7) return; flying.push({ m: loneFish(0x9aa57c), t: -flying.length * .07, from, to }); }

/* ---------- Tuschelinien ---------- */
const ink = new T.ShaderMaterial({ vertexColors: true, vertexShader: `varying vec3 vN,vC;void main(){vC=color;mat4 m=modelViewMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vC*=instanceColor;
  #endif
  vN=mat3(m)*normal;gl_Position=projectionMatrix*m*vec4(position,1.);}`,
  fragmentShader: 'varying vec3 vN,vC;void main(){gl_FragColor=vec4(normalize(vN)*.5+.5,.15+.85*fract(dot(vC,vec3(1.7,3.1,5.3))));}' });
const gRT = new T.WebGLRenderTarget(4, 4, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }); gRT.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
const cRT = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 });
const U = { c: { value: cRT.texture }, g: { value: gRT.texture }, z: { value: gRT.depthTexture }, px: { value: new T.Vector2() }, w: { value: 1 }, nf: { value: new T.Vector2(.2, 160) }, res: { value: new T.Vector2() } };
const post = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 v;uniform sampler2D c,g,z;uniform vec2 px,nf,res;uniform float w;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float inv(vec2 u){float d=texture2D(z,u).r;return (nf.y-d*(nf.y-nf.x))/(nf.x*nf.y);}
  void main(){vec2 s=v*res;float a=n(s*.045),b=n(s*.045+40.);vec2 u=v+(vec2(a,b)-.5)*px*2.6*w;float q=inv(u),dist=1./q;vec2 o=px*w*mix(1.,.62,smoothstep(8.,40.,dist))*(.62+.6*n(s*.02+9.));
  vec4 A=texture2D(g,u+o*vec2(-.5,-.5)),B=texture2D(g,u+o*vec2(.5,-.5)),C=texture2D(g,u+o*vec2(-.5,.5)),D=texture2D(g,u+o*vec2(.5,.5));
  float e=smoothstep(.25,.6,length(A.rgb-D.rgb)+length(B.rgb-C.rgb));e=max(e,step(.02,abs(A.a-D.a)+abs(B.a-C.a))*.92);
  float l=abs(inv(u+vec2(o.x,0.))+inv(u-vec2(o.x,0.))-2.*q)+abs(inv(u+vec2(0.,o.y))+inv(u-vec2(0.,o.y))-2.*q);e=max(e,smoothstep(.03,.09,l/q));
  e*=1.-.85*step(.86,n(s*.03+80.));e*=mix(1.,.45,smoothstep(25.,75.,dist));
  vec3 k=texture2D(c,v).rgb;float back=1./inv(v);k=mix(k,vec3(.36,.72,.68),.62*smoothstep(26.,95.,back)*step(back,150.));gl_FragColor=vec4(mix(k,vec3(.016,.035,.045),e*.93),1.);
  #include <colorspace_fragment>
  }` })); post.frustumCulled = false;
const postScene = new T.Scene(), postCam = new T.Camera(); postScene.add(post);
let ratio = Math.min(devicePixelRatio || 1, 2), slow = 0, frames = 0;
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); const W = Math.max(4, Math.floor(w * ratio)), H = Math.max(4, Math.floor(h * ratio)); gRT.setSize(W, H); cRT.setSize(W, H);
  U.px.value.set(1 / W, 1 / H); U.res.value.set(w, h); U.w.value = Math.max(1.15, ratio * 1.25); camera.aspect = w / h; camera.fov = w < h ? 66 : 50; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
function render() {
  sun.target.position.set(0, 0, player.position.z * .6); sun.position.copy(sun.target.position).add(dummy.position.set(-13, 21, 12)); sun.target.updateMatrixWorld();
  renderer.setClearColor(0x808080, 0); camera.layers.set(0); scene.overrideMaterial = ink; renderer.setRenderTarget(gRT); renderer.clear(); renderer.render(scene, camera); scene.overrideMaterial = null;
  camera.layers.enable(2); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(cRT); renderer.clear(); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.clear(); renderer.render(postScene, postCam); camera.layers.set(1); renderer.render(scene, camera);
}

/* ---------- Kamera hinter der Figur ---------- */
let yaw = PI, look = 0, shift = 0, side = 0; const eye = new T.Vector3(), aim = new T.Vector3();
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function update(dt, now, st) {                              // st: { at, heading, manual, moving, covered, calm }
  const p = player.position; if (st.moving && !st.manual) look *= Math.exp(-dt * 3);
  if (st.heading !== null) yaw = turn(yaw, st.heading, 1 - Math.exp(-dt * (st.manual ? .7 : 3)));
  const y = yaw + look, d = innerWidth < innerHeight ? 5 : 5.6, fx = Math.sin(y), fz = Math.cos(y);
  side += ((st.at && !st.moving ? .75 : 0) - side) * (1 - Math.exp(-dt * 3));     // an Stationen über die Schulter schauen
  const sx = -fz * side, sz = fx * side; eye.set(p.x - fx * d + sx, 2.85, p.z - fz * d + sz); aim.set(p.x + fx * 3 + sx, 1.25, p.z + fz * 3 + sz); camera.position.copy(eye); camera.lookAt(aim); sky.position.copy(eye);
  shift += (st.covered - shift) * (1 - Math.exp(-dt * 6)); camera.setViewOffset(innerWidth, innerHeight, 0, shift, innerWidth, innerHeight);
  truckT += dt; truck.position.z = truckT < 2.4 ? -10.6 + 2.3 * Math.min(1, truckT / 1.4) : Math.max(-10.6, -8.3 - (truckT - 2.4) * 2);
  for (const g of guests) if (g.on) {
    g.t += dt; const out = Math.max(0, g.t - 1.8), walking = g.t < 1.2 || out > 0; g.m.position.set(g.x, 0, out ? 9 + out * 3.6 : 13.2 - 4.2 * Math.min(1, g.t / 1.2)); g.m.rotation.y = out ? 0 : PI; stride(g.m, g.t * 10, walking ? 1 : 0);
    if (g.t > 1.25 && !g.done) { g.done = true; g.fish.visible = g.kind === 'ok'; if (g.kind !== 'ok') float(g.kind === 'leer' ? 'Ausverkauft?' : 'Igitt!', 'bad', g.x, 2.2, 9); } if (g.t > 3.4) { g.on = false; g.m.visible = false; }
  }
  for (let i = floats.length; i--;) { const f = floats[i]; f.t += dt; f.s.position.y += dt * .7; if (f.t > 1.4 || near(f.s.position.x, f.s.position.z) < 4) { scene.remove(f.s); floats.splice(i, 1); } }
  for (let i = flying.length; i--;) { const f = flying[i]; f.t += dt * 1.5; const t = Math.max(0, Math.min(1, f.t)); f.m.position.set(...f.from.map((v, j) => v + (f.to[j] - v) * t)); f.m.position.y += Math.sin(t * PI) * 1.8; f.m.rotation.x = t * 9; if (t >= 1) { scene.remove(f.m); f.m.children.forEach(c => c.geometry.dispose()); flying.splice(i, 1); } }
  if (!st.calm) { sky.material.uniforms.t.value = now / 1000; boat.position.y = -.55 + Math.sin(now / 800) * .09; boat.rotation.z = Math.sin(now / 1100) * .02; foam.forEach((f, i) => { f.position.y = -.74 + Math.sin(now / 900 + i) * .03; f.scale.x = 1 + Math.sin(now / 1300 + i * 2) * .25; }); for (const id in ST) ST[id].ring.scale.setScalar(1 + Math.sin(now / 300) * .06); }
  gulls.forEach((g, i) => { const a = (st.calm ? 0 : now / 5200) + i * 2.1, r = 8 + i * 2; g.position.set(Math.cos(a) * r, 5.6 + i * .9, -8 + Math.sin(a) * r * .8); g.rotation.y = -a; const f = st.calm ? .2 : Math.sin(now / 130 + i) * .5; g.wings[0].rotation.z = -f; g.wings[1].rotation.z = f; });
  for (const id in ST) { const g = ST[id].label.parent.position; ST[id].label.visible = id !== st.at && near(g.x, g.z) > 5; } if (binLabel) binLabel.visible = near(bin.position.x, bin.position.z) > 3.5;
  for (let i = popping.length; i--;) { const o = popping[i]; o.t += dt * 1.6; const t = Math.min(1, o.t); o.g.scale.setScalar(st.calm ? 1 : Math.max(.01, 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2))); if (t >= 1) popping.splice(i, 1); }
  if (!st.calm) extraBoats.forEach((b, i) => { b.position.y = -.55 + Math.sin(now / 850 + i * 1.7) * .09; });
  render();
  // Schwache Geräte: Auflösung senken statt ruckeln
  if (++frames > 40 && dt > .034) { if (++slow > 45 && ratio > .8) { ratio = Math.max(.75, ratio * .75); slow = 0; frames = 0; resize(); } } else slow = Math.max(0, slow - 1);
}
return { player, ST, clickable, camera, guest, float, fly, drawStock, grow, PIER, pierOpen, blocks, update, stride, arrive: () => { truckT = 0; }, drag: r => { look = Math.max(-2.6, Math.min(2.6, look + r)); }, heading: () => yaw + look };
};
