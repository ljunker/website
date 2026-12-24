// Scroll-Regie: Jede Szene liefert für ihren Fortschritt q (0…1) einen vollständigen Zustand aus Zahlen.
// Solange der Text einer Szene steht, läuft q. Dazwischen (eine Bildschirmhöhe) wird übergeblendet.
import * as T from 'three';
import { ladeModelle } from './modell.js';
import { Musik } from './klang.js';

// ---- Kontaktadresse
const KONTAKTADRESSE = 'remoty@kryptikk.de';

// ---- Farbbeispiele: Gehäuse, Knopf (auch Schriftzug)
const FARBEN = [
  { name: 'Nachtschwarz', mit: 'gelbem Knopf', gehaeuse: '#242228', knopf: '#ffcf3d' },
  { name: 'Kirschrot', mit: 'weißem Knopf', gehaeuse: '#c4122f', knopf: '#fbf3f1' },
  { name: 'Kobaltblau', mit: 'orangem Knopf', gehaeuse: '#1f45b4', knopf: '#ff6f2e' },
  { name: 'Tannengrün', mit: 'rosa Knopf', gehaeuse: '#1c5a41', knopf: '#f7a9bd' },
  { name: 'Kreideweiß', mit: 'rotem Knopf', gehaeuse: '#f3ebe7', knopf: '#c4122f' },
];
let farbe = FARBEN[0], beiFarbe = () => {};
function waehle(f) {
  farbe = f;
  document.getElementById('farbname').textContent = `${f.name} mit ${f.mit}`;
  document.getElementById('mail').href = `mailto:${KONTAKTADRESSE}?subject=${encodeURIComponent('Frage zu remoty')}&body=${encodeURIComponent(
    `Hallo,\n\nich habe eine Frage zu remoty:\n\n\nMeine Hilton-Anlage (Modell):\nLieblingsfarbe: ${f.name} mit ${f.mit}\n`)}`;
  beiFarbe(f);
}
FARBEN.forEach((f, i) => {
  const l = document.createElement('label'), r = document.createElement('input'), m = document.createElement('span');
  r.type = 'radio'; r.name = 'farbe'; r.id = `farbe-${i}`; r.checked = !i; r.setAttribute('aria-label', `${f.name} mit ${f.mit}`);
  m.style.background = f.gehaeuse; m.style.setProperty('--knopf', f.knopf);
  r.addEventListener('change', () => waehle(f)); l.append(r, m); document.getElementById('farben').append(l);
});
waehle(farbe);

const $ = (s) => document.querySelector(s);
const klemm = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const weich = (x, a = 0, b = 1) => { const u = klemm((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const GRAD = Math.PI / 180;
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
// Drehung in Rasten zu 15°: kurz stehen, dann weiterspringen
const rasten = (n) => { const g = Math.floor(n); return (g + weich(n - g, 0.35, 0.9)) * 15 * GRAD; };

// ---------------------------------------------------------------- Szenen
// az/el/roll: Blickrichtung in Grad. tx,ty,tz: Zielpunkt. hw/hh: halbe Bildgröße in mm, die in den Ausschnitt passen muss.
// ax,ay,aw,ah: Ausschnitt des Bildschirms für das Modell (0…1, von links oben).
const GRUND = {
  az: 0, el: 25, roll: 0, tx: 0, ty: 12, tz: 0, hw: 60, hh: 40, ax: 0.4, ay: 0.08, aw: 0.6, ah: 0.86,
  sx: 0, sy: 0, sz: 0, sry: 0, srz: 0, srx: 0, sAuf: 0, winkel: 0, druck: 0, mikX: 400, binder: 0,
  ex: 0, ey: 0, ez: -330, ery: 0, erx: 0, eAuf: 0, ohneDeckel: 0, leuchten: 0, boden: 0, schatten: 0.26, welle: 0, wellenAn: 0,
};
const RECHTS = { ax: 0.42, ay: 0.08, aw: 0.56, ah: 0.86 }, LINKS = { ax: 0.02, ay: 0.08, aw: 0.56, ah: 0.86 }, OBEN = { ax: 0.02, ay: 0.08, aw: 0.96, ah: 0.46 };
let hoch = false;

const SZENEN = {
  held: (q) => ({ ...GRUND, winkel: rasten(q * 14), sry: -38 + q * 16, el: 27 + q * 8, ty: 11, schatten: 0.3,
    ...(hoch ? { ax: 0, ay: 0.36, aw: 1, ah: 0.36, hw: 40, hh: 30, sry: -52 + q * 14, el: 33, tx: 3 } : { ax: 0.3, ay: 0.36, aw: 0.7, ah: 0.6, hw: 47, hh: 27, tx: 4 }) }),
  mikro: (q) => ({ ...GRUND, ...LINKS, winkel: rasten(14 + q * 3), mikX: 0, binder: weich(q, 0.05, 0.7), srz: 24, sry: -28 + q * 26, srx: 14, el: 18, tx: 26, ty: 4, hw: 90, hh: 70, schatten: 0,
    ...(hoch ? { ...OBEN, ay: 0.07, ah: 0.5, srz: 43, sry: -16 + q * 18, tx: 26, ty: 12, hw: 78, hh: 88, srx: 10 } : {}) }),
  raste: (q) => ({ ...GRUND, ...RECHTS, winkel: rasten(17 + q * 16), druck: weich(q, 0.8, 0.86) * (1 - weich(q, 0.92, 0.98)) * 1.6, sry: -84 + q * 34, el: 48 - q * 16, tx: 13 - q * 4, ty: 16, tz: 20 - q * 4, hw: 27, hh: 23, schatten: 0,
    ...(hoch ? { ...OBEN, hw: 19, hh: 22, sry: -78 + q * 30, tx: 10, tz: 22 } : {}) }),
  sender: (q) => { const a = weich(q, 0.03, 0.62); return { ...GRUND, ...LINKS, winkel: rasten(33), sAuf: a, sry: -24 + q * 14, el: 30 - a * 9, ty: 12 + a * 13, hw: 60, hh: 24 + a * 30, boden: -a * 34, schatten: 0.16,
    ...(hoch ? { ...OBEN, hw: 49, hh: 24 + a * 36, sry: -34 + q * 14, ah: 0.5 } : {}) }; },
  funk: (q) => ({ ...GRUND, ...RECHTS, winkel: rasten(33 + q * 9), sry: -32, sx: -46, sz: 42, ex: 42, ez: -52, ery: -24, az: 14 - q * 12, el: 38, tx: 6, ty: 4, hw: 108, hh: 88, welle: q, wellenAn: 1,
    ...(hoch ? { ...OBEN, sx: -22, sz: 62, ex: 18, ez: -48, tx: 4, tz: 4, hw: 74, hh: 90, el: 44 } : {}) }),
  empfaenger: (q) => { const a = weich(q, 0.03, 0.62); return { ...GRUND, ...LINKS, winkel: rasten(42), sx: -230, sz: 90, ex: 0, ez: 0, ery: 26 + q * 22, el: 40 - a * 4, eAuf: a, tx: -6, ty: 8 + a * 30, hw: 74, hh: 46 + a * 43, boden: -a * 8, leuchten: 0,
    ...(hoch ? { ...OBEN, hw: 60, hh: 46 + a * 42, ah: 0.5 } : {}) }; },
  probe: () => ({ ...GRUND, winkel: rasten(25), sx: 0, sz: 72, sry: 0, ex: 0, ez: -4, ery: 0, ohneDeckel: 1, leuchten: 1, el: 62, ty: 6, tz: 15, hw: 58, hh: 66, ax: 0.25, ay: 0.06, aw: 0.5, ah: 0.9,
    ...(hoch ? { ax: 0.03, ay: 0.2, aw: 0.94, ah: 0.5, el: 66, hw: 44, hh: 64 } : {}) }),
  ende: (q) => ({ ...GRUND, ...RECHTS, sx: 4, sy: 20.6, sz: 6, sry: -24, winkel: rasten(q * 8), ex: 0, ez: 0, ery: 16, az: -6 + q * 14, el: 32, ty: 16, hw: 76, hh: 58, schatten: 0.34,
    ...(hoch ? { ...OBEN, hw: 62, hh: 46, tx: -5 } : {}) }),
};

// Beschriftung: [Bauteil, Text, Richtung breit [dx, dy], Richtung schmal]. Pixel, ab Ankerpunkt.
const FAHNEN = {
  sender: [['knopf', 'Drehknopf', [60, -10], [-40, -12]], ['deckel', 'Deckel', [-30, -60], [-6, -44]], ['akku', 'Akku, ca. 250 mAh', [30, 74], null], ['usb', 'Funkmodul mit USB-C', [6, 74], [20, 46]], ['geber', 'Drehgeber mit Taster', [50, 14], null], ['boden', 'Boden mit Rille für den Griff', [-20, 62], [-6, 32]]],
  empfaenger: [['deckel', 'Deckel', [50, -30], [6, -26]], ['relais', '8 Halbleiterrelais', [150, -34], [50, -30]], ['kette', '8 Widerstandsstufen', [84, 30], null], ['xiao', 'Funkmodul mit USB-C', [-60, -64], [-30, -44]], ['kabel', 'Klinkenkabel zur Anlage', [-20, 30], null]],
};

// ---------------------------------------------------------------- Aufbau
const buehne = $('#buehne');
let maler;
try {
  maler = new T.WebGLRenderer({ canvas: buehne, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch { document.documentElement.classList.add('ohne3d'); }
if (maler) los().catch((f) => { console.error(f); document.documentElement.classList.add('ohne3d'); });

function lichtraum() {      // Studio: große weiche Flächen, die sich in Kunststoff und Metall spiegeln
  const s = new T.Scene(); s.background = new T.Color(0.42, 0.38, 0.39);
  const tafel = (x, y, z, w, h, hell) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(hell, hell, hell), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  tafel(0, 9, 0, 11, 7, 3.4); tafel(-10, 4, 4, 5, 9, 2.6); tafel(9, 3, 6, 3, 8, 2.2); tafel(2, 2, -10, 12, 4, 1.4); tafel(0, -9, 0, 14, 14, 0.35);
  return s;
}

async function los() {
  maler.toneMapping = T.NeutralToneMapping; maler.toneMappingExposure = 1;
  maler.shadowMap.enabled = true; maler.shadowMap.type = T.PCFSoftShadowMap;
  const welt = new T.Scene(), kamera = new T.PerspectiveCamera(24, 1, 20, 3000);
  const pm = new T.PMREMGenerator(maler); welt.environment = pm.fromScene(lichtraum(), 0.03).texture; welt.environmentIntensity = 0.78;
  const sonne = new T.DirectionalLight('#fff6f0', 2.1); sonne.castShadow = true;
  sonne.shadow.mapSize.set(2048, 2048); sonne.shadow.radius = 5; sonne.shadow.bias = -0.0004; sonne.shadow.normalBias = 0.25;
  Object.assign(sonne.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 700 });
  welt.add(sonne, sonne.target);
  const boden = new T.Mesh(new T.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#3b0512', opacity: 0.3 }));
  boden.receiveShadow = true; welt.add(boden);

  const { sender, empfaenger } = await ladeModelle();
  welt.add(sender.wurzel, empfaenger.wurzel);
  beiFarbe = (f) => { sender.farbe(f); empfaenger.farbe(f); dreckig = true; };
  sender.farbe(farbe); empfaenger.farbe(farbe);

  // Funkwellen: flache Ringe auf dem Boden, Hinweg rot, Bestätigung weiß
  const wellen = Array.from({ length: 6 }, (_, i) => {
    const m = new T.Mesh(new T.RingGeometry(0.965, 1, 60, 1, -0.62, 1.24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: i < 3 ? '#c4122f' : '#ffffff', transparent: true, depthWrite: false }));
    m.renderOrder = -1; welt.add(m); return m;
  });

  const fahnen = {};
  for (const [sz, liste] of Object.entries(FAHNEN)) fahnen[sz] = liste.map(([teil, text, breit, schmal]) => {
    const el = document.createElement('div'); el.className = `fahne auf-${sz}`;
    const i = document.createElement('i'), s = document.createElement('span'); s.textContent = text; el.append(i, s); $('#marken').append(el);
    return { el, i, s, breit, schmal, an: (sz === 'sender' ? sender : empfaenger).marken[teil] };
  });

  // ---- Maße
  const abschnitte = [...document.querySelectorAll('[data-szene]')].map((el) => ({ el, f: SZENEN[el.dataset.szene], name: el.dataset.szene }));
  let B = 0, H = 0, sicht = 0, dreckig = true;
  function messen() {
    B = document.documentElement.clientWidth; sicht = innerHeight;
    const lvh = buehne.clientHeight;                                    // 100lvh: Bild bleibt stehen, wenn die Handyleiste ein- und ausfährt
    hoch = matchMedia('(max-aspect-ratio: 1/1)').matches;
    const dpr = Math.min(devicePixelRatio || 1, hoch ? 2.5 : 2);
    if (H !== lvh || maler.domElement.width !== Math.floor(B * dpr) || maler.getPixelRatio() !== dpr) { H = lvh; maler.setPixelRatio(dpr); maler.setSize(B, H, false); }
    for (const a of abschnitte) {
      a.von = a.el.offsetTop; a.bis = a.von + a.el.offsetHeight - sicht;
      // Hochformat: das Modell bekommt genau den Platz, den der Text frei lässt
      const halt = a.el.querySelector('.halt'), o = halt.getBoundingClientRect().top, kante = (s, k) => halt.querySelector(s).getBoundingClientRect()[k] - o;
      const von = a.name === 'held' ? kante('h1', 'bottom') : a.name === 'probe' ? kante('.text', 'bottom') : 20;
      const bis = a.name === 'probe' ? kante('.anzeige', 'top') : kante('.text', 'top');
      a.frei = hoch ? { ay: (von + 14) / H, ah: Math.max(0.15, (bis - von - 34) / H) } : null;
    }
    a11y(); dreckig = true;
  }
  const flach = [...document.querySelectorAll('.seite')];

  // ---- Ausprobieren
  const musik = new Musik(), dreher = $('#dreher');
  let laut = 50, vorher = 50, knopfZiel = 25 * 15 * GRAD, knopfIst = knopfZiel, druckZiel = 0, druckIst = 0;
  const zahl = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const STUFEN = [77.6, 154, 312, 624, 1250, 2500, 5000, 10000];
  const code = () => Math.floor(((100 - laut) * 255 + 50) / 100);        // wie volumeToCode() in der Firmware
  function a11y() {
    const r = STUFEN.reduce((s, w, b) => s + ((code() >> b) & 1 ? w : 0), 0);
    $('#prozent').textContent = `${laut} %`; $('#prozent').style.fontStretch = `${50 + laut}%`;
    $('#ohm').textContent = r < 1000 ? `${Math.round(r)} Ω` : `${zahl.format(r / 1000)} kΩ`;
    dreher.setAttribute('aria-valuenow', laut); dreher.setAttribute('aria-valuetext', `${laut} Prozent`);
    musik.setze(laut / 100); dreckig = true;
  }
  const stelle = (v) => { const n = klemm(v, 0, 100); if (n === laut) return; laut = n; a11y(); };
  const drehe = (r) => { const alt = laut; stelle(laut + r * 2); knopfZiel += (laut - alt) / 2 * 15 * GRAD; dreckig = true; };
  const druecke = () => { druckZiel = 1.6; setTimeout(() => { druckZiel = 0; dreckig = true; }, 130); if (laut) { vorher = laut; stelle(0); } else stelle(vorher || 50); };
  let zug = null;
  const wohin = (e) => { const r = dreher.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
  dreher.addEventListener('pointerdown', (e) => { if (e.button) return; dreher.setPointerCapture(e.pointerId); zug = { w: wohin(e), rest: 0, weg: 0 }; });
  dreher.addEventListener('pointermove', (e) => {
    if (!zug) return;
    const w = wohin(e); let d = w - zug.w; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    zug.w = w; zug.rest += d / (15 * GRAD); zug.weg += Math.abs(d);
    const n = Math.trunc(zug.rest); if (n) { zug.rest -= n; drehe(n); }
  });
  const ende = (e) => { if (zug && e.type === 'pointerup' && zug.weg < 0.12) druecke(); zug = null; };
  dreher.addEventListener('pointerup', ende); dreher.addEventListener('pointercancel', ende);
  dreher.addEventListener('keydown', (e) => {
    const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -50, End: 50 }[e.key];
    if (s) drehe(s); else if (e.key === 'Enter' || e.key === ' ') druecke(); else return;
    e.preventDefault();
  });
  const schalter = $('#musik');
  const musikAus = () => { if (!musik.laeuft) return; musik.stopp(); schalter.textContent = 'Musik einschalten'; schalter.setAttribute('aria-pressed', 'false'); };
  schalter.addEventListener('click', () => { if (musik.laeuft) return musikAus(); musik.start(); schalter.textContent = 'Musik ausschalten'; schalter.setAttribute('aria-pressed', 'true'); });
  document.addEventListener('visibilitychange', () => document.hidden && musikAus());
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) musikAus(); }).observe($('#probieren'));

  // ---- Zustand für eine Scrollposition
  const bild = (a, q) => Object.assign(a.f(q), a.frei);
  function zustand(y) {
    const n = abschnitte.length;
    let i = 0; while (i < n - 1 && y >= abschnitte[i + 1].von) i++;
    const a = abschnitte[i], b = abschnitte[i + 1];
    const q = a.bis > a.von ? klemm((y - a.von) / (a.bis - a.von)) : 0;
    if (!b || y <= a.bis) return { z: bild(a, ruhig.matches ? 0.75 : q), name: a.name, q: ruhig.matches ? 0.75 : q, fest: 1 };
    let u = (y - a.bis) / (b.von - a.bis);
    if (ruhig.matches) return { z: bild(u < 0.5 ? a : b, 0.75), name: (u < 0.5 ? a : b).name, q: 0.75, fest: 1 };
    u = weich(u, 0.04, 0.96);
    const za = bild(a, 1), zb = bild(b, 0), z = {};
    for (const k in za) z[k] = za[k] + (zb[k] - za[k]) * u;
    return { z, name: u < 0.5 ? a.name : b.name, q: u < 0.5 ? 1 : 0, fest: Math.abs(u - 0.5) * 2 };
  }

  const v = new T.Vector3(), ziel = new T.Vector3();
  function male(y) {
    const { z, name, q, fest } = zustand(y);
    // im Probe-Teil übernimmt der Knopf den Wert von Hand
    const probe = abschnitte.find((a) => a.name === 'probe'), hand = name === 'probe' ? fest : 0;
    const winkel = z.winkel + (knopfIst - z.winkel) * hand;
    sender.wurzel.position.set(z.sx, z.sy, z.sz); sender.wurzel.rotation.set(z.srx * GRAD, z.sry * GRAD, z.srz * GRAD, 'ZYX');
    empfaenger.wurzel.position.set(z.ex, z.ey, z.ez); empfaenger.wurzel.rotation.set(z.erx * GRAD, z.ery * GRAD, 0);
    sender.wurzel.visible = z.sx > -225; empfaenger.wurzel.visible = z.ez > -325;
    sender.setze({ auf: z.sAuf, winkel, druck: z.druck + druckIst * hand, mikX: z.mikX, binderZu: z.binder });
    empfaenger.setze({ auf: z.eAuf, ohneDeckel: z.ohneDeckel, code: code(), leuchten: z.leuchten });
    boden.position.y = z.boden - 0.05; boden.material.opacity = z.schatten; boden.visible = z.schatten > 0.01;
    wellen.forEach((m, i) => {
      const hin = i < 3, p = klemm(z.welle * 1.9 - (hin ? 0 : 0.75) - (i % 3) * 0.16);
      const von = hin ? sender.wurzel.position : empfaenger.wurzel.position;
      const nach = hin ? empfaenger.wurzel.position : sender.wurzel.position;
      m.rotation.y = Math.atan2(von.z - nach.z, nach.x - von.x);
      m.position.set(von.x, z.boden + 0.1, von.z); m.scale.setScalar(26 + p * 84);
      m.material.opacity = z.wellenAn * weich(p, 0, 0.12) * (1 - weich(p, 0.6, 1)); m.visible = m.material.opacity > 0.01;
    });

    // Kamera: Abstand so, dass hw × hh in den Ausschnitt passt; Bildmitte liegt in der Mitte des Ausschnitts
    const tan = Math.tan(kamera.fov * GRAD / 2);
    const d = Math.max(z.hh / (tan * z.ah), z.hw / (tan * (B / H) * z.aw));
    ziel.set(z.tx, z.ty, z.tz);
    kamera.position.set(Math.sin(z.az * GRAD) * Math.cos(z.el * GRAD), Math.sin(z.el * GRAD), Math.cos(z.az * GRAD) * Math.cos(z.el * GRAD)).multiplyScalar(d).add(ziel);
    kamera.up.set(0, 1, 0); kamera.lookAt(ziel); if (z.roll) kamera.rotateZ(z.roll * GRAD);
    kamera.aspect = B / H; kamera.setViewOffset(B, H, -(z.ax + z.aw / 2 - 0.5) * B, -(z.ay + z.ah / 2 - 0.5) * H, B, H);
    sonne.position.copy(ziel).add(v.set(-90, 210, 120)); sonne.target.position.copy(ziel);
    maler.render(welt, kamera);

    const punkt = (o) => { o.getWorldPosition(v).project(kamera); return [(v.x + 1) / 2 * B, (1 - v.y) / 2 * H]; };
    for (const [sz, liste] of Object.entries(fahnen)) {
      const da = sz === name ? weich(q, 0.5, 0.64) * weich(fest, 0.7, 1) : 0;
      for (const f of liste) {
        const r = B < 1100 ? f.schmal : f.breit;
        f.el.style.opacity = r ? da : 0;
        if (!da || !r) continue;
        const [x, yy] = punkt(f.an), senkrecht = Math.abs(r[1]) > Math.abs(r[0]);
        f.el.style.transform = `translate(${x.toFixed(1)}px,${yy.toFixed(1)}px)`;
        f.i.style.width = `${Math.hypot(...r)}px`; f.i.style.transform = `rotate(${Math.atan2(r[1], r[0])}rad)`;
        f.el.classList.toggle('links', !senkrecht && r[0] < 0);
        f.s.style.left = `${r[0]}px`; f.s.style.top = `${r[1]}px`;
        f.s.style.transform = senkrecht ? `translate(-50%, ${r[1] < 0 ? '-110%' : '10%'})` : '';
      }
    }
    if (name === 'probe') {      // Greiffläche genau über den Knopf legen
      const [cx, cy] = punkt(knopfMitte), [rx] = punkt(knopfRand), r = Math.max(Math.abs(rx - cx) * 1.25, 52);
      const oben = probe.el.querySelector('.halt').getBoundingClientRect();
      dreher.style.cssText = `width:${2 * r}px;height:${2 * r}px;transform:translate(${cx - oben.left - r}px,${cy - oben.top - r}px)`;
    }
  }
  const knopfMitte = new T.Object3D(), knopfRand = new T.Object3D();
  knopfMitte.position.set(26.8, 27, 0); knopfRand.position.set(37.8, 27, 0); sender.wurzel.add(knopfMitte, knopfRand);

  // ---- Schleife: rechnet nur, wenn sich etwas bewegt und die Bühne zu sehen ist
  let ist = scrollY, zuletzt = 0, schub = 0;
  function takt(t) {
    requestAnimationFrame(takt);
    const dt = Math.min(0.05, (t - zuletzt) / 1000); zuletzt = t;
    const soll = klemm(scrollY, 0, document.documentElement.scrollHeight);
    const weit = Math.abs(soll - ist);
    if (weit > 0.3) { ist = ruhig.matches || weit > sicht * 3 ? soll : ist + (soll - ist) * (1 - Math.exp(-dt * 9)); dreckig = true; } else ist = soll;
    for (const [a, b, setz] of [[knopfIst, knopfZiel, (x) => { knopfIst = x; }], [druckIst, druckZiel, (x) => { druckIst = x; }]])
      if (Math.abs(a - b) > 0.002) { setz(a + (b - a) * (1 - Math.exp(-dt * 26))); dreckig = true; }
    // am Seitenende (Fußzeile) scrollt das Modell mit dem Text nach oben
    const ueber = Math.max(0, scrollY - abschnitte.at(-1).bis);
    if (ueber !== schub) { schub = ueber; buehne.style.transform = ueber ? `translateY(${-ueber}px)` : ''; }
    if (!dreckig) return;
    dreckig = false;
    const y = scrollY, verdeckt = flach[0].offsetTop <= y && flach.at(-1).offsetTop + flach.at(-1).offsetHeight >= y + sicht;
    if (!verdeckt) male(ist);
  }
  addEventListener('resize', messen); ruhig.addEventListener('change', messen);
  new ResizeObserver(messen).observe(document.body);
  document.fonts?.ready.then(messen);
  messen(); requestAnimationFrame(takt);
  document.documentElement.classList.add('bereit');
}
