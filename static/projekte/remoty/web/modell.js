// 3D-Modelle von Sender Stab und Empfänger.
// Gehäuse: aus gehaeuse/remoty_gehaeuse.scad (modell/teile.bin). Platinen: Bilder aus den KiCad-Layouts.
// Bauteile: hier gebaut, Lage wie im Layout. Alle Maße in mm, Aufbau mit z nach oben wie im CAD.
import * as T from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

export const FARBE = {
  gehaeuse: '#242228', knopf: '#ffcf3d', schrift: '#ffcf3d', schwarz: '#17151a',
  zinn: '#d5d9dd', gold: '#d9a83a', akku: '#2b57a5', kapton: '#d88f1f', relaisAn: '#ff7fa6',
};
const basis = new URL('./modell/', import.meta.url);

const matt = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
const glatt = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0 });
const metall = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.95 });

// Sammelt Formen und legt sie je Material zu einem Netz zusammen (wenige Zeichenaufrufe).
class Topf {
  constructor() { this.t = new Map(); }
  add(geo, farbe, mat = matt, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1)));
    if (!this.t.has(mat)) this.t.set(mat, []);
    this.t.get(mat).push([g, new T.Color(farbe)]);
    return this;
  }
  fertig() {
    const gruppe = new T.Group();
    for (const [mat, liste] of this.t) {
      const n = liste.reduce((s, [g]) => s + g.attributes.position.count, 0);
      const p = new Float32Array(n * 3), no = new Float32Array(n * 3), c = new Float32Array(n * 3);
      let o = 0;
      for (const [g, f] of liste) {
        p.set(g.attributes.position.array, o * 3);
        no.set(g.attributes.normal.array, o * 3);
        for (let i = 0; i < g.attributes.position.count; i++) c.set([f.r, f.g, f.b], (o + i) * 3);
        o += g.attributes.position.count;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(p, 3));
      geo.setAttribute('normal', new T.BufferAttribute(no, 3));
      geo.setAttribute('color', new T.BufferAttribute(c, 3));
      gruppe.add(schatten(new T.Mesh(geo, mat)));
    }
    return gruppe;
  }
}
const schatten = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const box = (x, y, z, r = 0.2, s = 2) => new RoundedBoxGeometry(x, y, z, s, Math.min(r, x / 2, y / 2, z / 2));
const zyl = (r, h, seg = 24, r2 = r) => new T.CylinderGeometry(r2, r, h, seg).rotateX(Math.PI / 2);   // Achse z
const HALB = Math.PI / 2;

function rundplatte(w, h, r) {
  const s = new T.Shape();
  s.moveTo(r, 0).lineTo(w - r, 0).absarc(w - r, r, r, -HALB, 0).lineTo(w, h - r).absarc(w - r, h - r, r, 0, HALB)
    .lineTo(r, h).absarc(r, h - r, r, HALB, Math.PI).lineTo(0, r).absarc(r, r, r, Math.PI, 1.5 * Math.PI);
  return s;
}

function textbild(w, h, malen) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  malen(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function aufkleber(bx, by, tex, x, y, z, opt = {}) {
  const m = new T.Mesh(new T.PlaneGeometry(bx, by),
    new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, ...opt }));
  m.position.set(x, y, z); m.receiveShadow = true;
  return m;
}

// Kabel/Draht durch Punkte. mit setze(punkte) lässt es sich beim Auseinanderziehen nachführen.
class Draht {
  constructor(farbe, r, mat = glatt, seg = 24) {
    this.r = r; this.seg = seg;
    const m = mat.clone(); m.vertexColors = false; m.color = new T.Color(farbe);
    this.netz = schatten(new T.Mesh(new T.BufferGeometry(), m));
  }
  setze(p) {
    this.netz.geometry.dispose();
    this.netz.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(p.map((v) => new T.Vector3(...v)), false, 'centripetal'), this.seg, this.r, 10);
    return this;
  }
}

async function ladeTeile() {
  const [plan, roh] = await Promise.all([
    fetch(new URL('teile.json', basis)).then((r) => r.json()),
    fetch(new URL('teile.bin', basis)).then((r) => r.arrayBuffer()),
  ]);
  return Object.fromEntries(Object.entries(plan).map(([name, t]) => {
    const g = new T.BufferGeometry(), p = new Int16Array(roh, t.p, t.ecken * 4), f = new Float32Array(t.ecken * 3);
    for (let i = 0; i < t.ecken; i++) for (let k = 0; k < 3; k++) f[i * 3 + k] = p[i * 4 + k] / 300;
    g.setAttribute('position', new T.BufferAttribute(f, 3));
    g.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Int8Array(roh, t.n, t.ecken * 4), 4), 3, 0, true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(roh, t.i, t.indizes), 1));
    return [name, g];
  }));
}
const ladeBild = (name) => new T.TextureLoader().loadAsync(new URL(name, basis).href).then((t) => {
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
});

function platine(w, h, d, oben, unten) {
  const g = new T.Group(), form = rundplatte(w, h, 2);
  const kern = new T.ExtrudeGeometry(form, { depth: d, bevelEnabled: false, curveSegments: 10 });
  g.add(schatten(new T.Mesh(kern, new T.MeshStandardMaterial({ color: '#a9a06b', roughness: 0.8 }))));
  const flaeche = (tex, unterseite) => {
    const geo = new T.ShapeGeometry(form, 10), uv = geo.attributes.uv, p = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, unterseite ? p.getX(i) / w : p.getX(i) / w, p.getY(i) / h);
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex, color: tex ? '#fff' : '#1b6b3d', roughness: 0.42, side: unterseite ? T.BackSide : T.FrontSide }));
    m.position.z = unterseite ? -0.02 : d + 0.02; m.receiveShadow = true;
    return m;
  };
  g.add(flaeche(oben, false), flaeche(unten, true));
  return g;
}

// Seeed XIAO ESP32-C3, Ursprung: Mitte des Moduls, Unterseite. USB-C zeigt nach -x.
function xiao() {
  const t = new Topf();
  t.add(new T.ExtrudeGeometry(rundplatte(21, 17.78, 1.6), { depth: 1, bevelEnabled: false, curveSegments: 8 }), '#1c1b22', glatt, -10.5, -8.89, 0);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) t.add(box(1.5, 1.6, 1.08, 0.05, 1), FARBE.gold, metall, -7.62 + i * 2.54, s * 8.12, 0.5);
  t.add(box(7.8, 12.6, 1.9, 0.25), FARBE.zinn, metall, 3, 0, 1.9);
  // USB-C-Buchse: Hülse mit Öffnung
  const huelse = rundLoch(9, 3.2, 1.3, 0.32);
  t.add(new T.ExtrudeGeometry(huelse, { depth: 7.4, bevelEnabled: false, curveSegments: 10 }).rotateX(HALB).rotateZ(-HALB), FARBE.zinn, metall, -4.4, 0, 2.7);
  t.add(box(6, 8.2, 2.5, 0.8), '#0d0c0f', matt, -7.0, 0, 2.7);
  t.add(box(6.4, 6.2, 0.7, 0.2), '#29272d', matt, -8.3, 0, 2.7);
  for (const s of [-1, 1]) t.add(box(2.2, 1.7, 0.9, 0.15), FARBE.zinn, metall, -2.7, s * 2.6, 1.4).add(box(1.1, 0.9, 0.4, 0.1), '#222', matt, -2.7, s * 2.6, 1.95);
  t.add(box(2.6, 2.6, 0.6, 0.1), '#e8e0cc', matt, 8.6, 0, 1.3).add(zyl(1, 0.9, 20), FARBE.gold, metall, 8.6, 0, 1.7);
  const g = t.fertig();
  g.add(aufkleber(7, 5, textbild(280, 200, (c) => {
    c.fillStyle = '#54585e'; c.textAlign = 'center'; c.font = '700 62px Helvetica, Arial, sans-serif'; c.fillText('XIAO', 140, 92);
    c.font = '38px Helvetica, Arial, sans-serif'; c.fillText('ESP32C3', 140, 146);
  }), 3, 0, 2.87));
  return g;
}
function rundLoch(w, h, r, d) {
  const form = (x, y, q) => {
    const s = new T.Path();
    s.moveTo(-x + q, -y).lineTo(x - q, -y).absarc(x - q, -y + q, q, -HALB, 0).lineTo(x, y - q).absarc(x - q, y - q, q, 0, HALB)
      .lineTo(-x + q, y).absarc(-x + q, y - q, q, HALB, Math.PI).lineTo(-x, -y + q).absarc(-x + q, -y + q, q, Math.PI, 1.5 * Math.PI);
    return s;
  };
  const s = new T.Shape(form(w / 2, h / 2, r).getPoints(10));
  s.holes.push(form(w / 2 - d, h / 2 - d, r - d));
  return s;
}

function baueSender(teile, oben, unten) {
  const wurzel = new T.Group(), s = new T.Group();
  s.rotation.x = -HALB; s.position.set(-39.725, 0, 9.75);      // CAD (z oben) -> Szene (y oben), mittig
  wurzel.add(s);
  const kunststoff = new T.MeshStandardMaterial({ color: FARBE.gehaeuse, roughness: 0.48 });
  const hell = new T.MeshStandardMaterial({ color: FARBE.knopf, roughness: 0.42 });
  const PCB = 4.1, OBEN = 5.1;
  const teil = {};
  const neu = (name) => { teil[name] = new T.Group(); s.add(teil[name]); return teil[name]; };

  neu('boden').add(schatten(new T.Mesh(teile.s_unten, kunststoff)));
  neu('deckel').add(schatten(new T.Mesh(teile.s_deckel, kunststoff)), new T.Mesh(teile.s_schrift, hell));

  const p = neu('platine');
  const brett = platine(79.45, 19.5, 1, oben, unten); brett.position.z = PCB; p.add(brett);
  const t = new Topf();
  // Unterseite: R1–R3, C1–C3 (0805)
  for (const [x, y, f] of [[60.5, 16.21, '#b99263'], [74.5, 16.54, '#b99263'], [74.5, 5.34, '#b99263'], [57.5, 16.25, '#1c1b1f'], [72, 14.5, '#1c1b1f'], [72, 3.3, '#1c1b1f']])
    t.add(box(1.25, 1.3, 0.6, 0.05, 1), f, matt, x, 19.5 - y, PCB - 0.32).add(box(1.27, 2.05, 0.55, 0.05, 1), FARBE.zinn, metall, x, 19.5 - y, PCB - 0.3);
  // Schiebeschalter MSK-12C02
  t.add(box(2.7, 6.7, 1.4, 0.15), FARBE.zinn, metall, 77.35, 9.75, OBEN + 0.75).add(box(1.7, 1.4, 0.9, 0.2), FARBE.schwarz, matt, 79.4, 8.95, OBEN + 0.75);
  for (const y of [7.45, 8.95, 12]) t.add(box(1.2, 0.5, 0.25, 0.05, 1), FARBE.zinn, metall, 75.6, 19.5 - y, OBEN + 0.15);
  p.add(t.fertig());

  const x = neu('xiao'), xm = xiao(); xm.position.set(10.5, 9.75, OBEN); x.add(xm);

  const a = neu('akku');
  a.add(new Topf().add(box(29.6, 16.8, 5.8, 1.1, 4), '#c9ced4', metall, 44, 9.75, OBEN + 3.1)
    .add(box(4.4, 16.9, 5.0, 0.8, 3), FARBE.kapton, glatt, 31.2, 9.75, OBEN + 3.1).fertig());
  a.add(aufkleber(24, 14.6, textbild(960, 584, (c, w, h) => {
    c.fillStyle = FARBE.akku; c.fillRect(0, 0, w, h); c.fillStyle = '#f3f6fb'; c.textAlign = 'center';
    c.font = '700 118px Helvetica, Arial, sans-serif'; c.fillText('LP601730', w / 2, 280);
    c.font = '72px Helvetica, Arial, sans-serif'; c.fillText('3,7 V   250 mAh', w / 2, 400);
  }), 46, 9.75, OBEN + 6.03));

  // Drehgeber PEC11R: Körper bleibt auf der Platine, Achse dreht mit
  const d = neu('geber'), dt = new Topf(), dx = 66.5, dy = 9.75;
  dt.add(box(11.8, 12, 2.6, 0.3), FARBE.schwarz, matt, dx, dy, OBEN + 1.4).add(box(12.2, 11.2, 3.9, 0.3), FARBE.zinn, metall, dx, dy, OBEN + 4.5)
    .add(zyl(3.5, 7, 40), FARBE.zinn, metall, dx, dy, OBEN + 6.5 + 3.4);
  for (let i = 0; i < 8; i++) dt.add(new T.TorusGeometry(3.5, 0.16, 6, 40), '#b9bec4', metall, dx, dy, OBEN + 7.6 + i * 0.75);
  for (const [ox, oy] of [[-2.5, -7.3], [0, -7.3], [2.5, -7.3], [-2.5, 7], [2.5, 7]])
    dt.add(box(0.8, 1.6, 0.35, 0.1, 1), FARBE.zinn, metall, dx + ox, dy + oy * 0.95, OBEN + 0.5).add(zyl(0.75, 0.7, 16, 0.4), FARBE.zinn, metall, dx + ox, dy + oy, OBEN + 0.35);
  d.add(dt.fertig());
  const achse = new T.Group(); achse.position.set(dx, dy, 0); d.add(achse);
  const af = new T.Shape(); af.absarc(0, 0, 2.98, 1.05, 2 * Math.PI - 1.05);
  achse.add(new Topf().add(zyl(2.98, 6, 32), FARBE.zinn, metall, 0, 0, OBEN + 15)
    .add(new T.ExtrudeGeometry(af, { depth: 4.5, bevelEnabled: false, curveSegments: 32 }), FARBE.zinn, metall, 0, 0, OBEN + 16.4).fertig());

  const k = neu('knopf'), dreh = new T.Group(); dreh.position.set(dx, dy, 0); k.add(dreh);
  dreh.add(schatten(new T.Mesh(teile.s_knopf, hell)));
  // Farbpunkt, damit man die Drehung sieht
  const punkt = new T.Mesh(new T.CircleGeometry(1.35, 32), new T.MeshStandardMaterial({ color: FARBE.gehaeuse, roughness: 0.5 }));
  punkt.position.set(0, 7, 27.33); punkt.receiveShadow = true; dreh.add(punkt);

  const rot = new Draht('#d3302f', 0.42), sw = new Draht('#1d1c20', 0.42); s.add(rot.netz, sw.netz);

  // ---- Mikrofon (nur zur Anschauung), Achse längs x unter der Rille
  const mik = new T.Group(); mik.position.set(0, 9.75, -17.1); s.add(mik);
  const lathe = (pkt, seg = 72) => new T.LatheGeometry(pkt.map(([r, h]) => new T.Vector2(r, h)), seg).rotateZ(-HALB);  // Achse x
  const griff = [[0, -66], [11.4, -66], [12, -65.2], [12, -52], [12.6, -51], [16.4, 0], [18, 60], [18.3, 86], [18.9, 87], [23.2, 104], [23.6, 106], [23.6, 108]];
  mik.add(schatten(new T.Mesh(lathe(griff), new T.MeshStandardMaterial({ color: '#2a282d', roughness: 0.5, metalness: 0.25 }))));
  mik.add(schatten(new T.Mesh(lathe([[23.6, 108], [25.2, 108.4], [25.2, 113.6], [23.6, 114]]), new T.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.28, metalness: 0.95 }))));
  const gitter = textbild(64, 64, (c) => {
    c.fillStyle = '#25242a'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#e6e8ec'; c.lineWidth = 15;
    for (let i = -64; i <= 128; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); }
  });
  gitter.wrapS = gitter.wrapT = T.RepeatWrapping; gitter.repeat.set(58, 24);
  const kugel = []; for (let i = 0; i <= 28; i++) { const w = -0.78 + (i / 28) * (HALB + 0.78); kugel.push([Math.max(0, 28.2 * Math.cos(w)), 131 + 28.2 * Math.sin(w)]); }
  mik.add(schatten(new T.Mesh(lathe(kugel, 96), new T.MeshStandardMaterial({ map: gitter, bumpMap: gitter, bumpScale: 1.5, roughness: 0.42, metalness: 0.7 }))));
  const xlr = new Topf().add(zyl(9.4, 30, 40, 9.4), '#1a191c', glatt, -80, 0, 0, 0, HALB).add(zyl(6.4, 18, 32, 4), '#111013', matt, -103, 0, 0, 0, -HALB).fertig(); mik.add(xlr);
  mik.add(new Draht('#131216', 3.2, matt, 60).setze([[-110, 0, 0], [-140, 0, -3], [-190, 20, -14], [-260, 10, -16], [-360, 60, -16]]).netz);

  // Kabelbinder: durch den Kanal im Boden, dann als gespanntes Band um den Griff
  const binder = [14.5, 47.5].map((bx) => {
    const r = 16.4 + (bx / 60) * 1.6 + 0.6, hy = 12.2, hz = 2.9 + 17.1;     // Austritt aus der Wand, relativ zur Mikrofonachse
    const abst = Math.hypot(hy, hz), w0 = Math.atan2(hz, hy) - Math.acos(r / abst);   // Tangentenpunkt
    const pkt = [[-hy, hz], [hy, hz]];
    for (let i = 0; i <= 40; i++) { const w = w0 - (i / 40) * (Math.PI + 2 * w0); pkt.push([r * Math.cos(w), r * Math.sin(w)]); }
    pkt.push([-hy, hz]);
    const v = [], ix = [], B = 1.25, D = 1;
    pkt.forEach(([y, z], i) => {
      const a0 = pkt[Math.max(0, i - 1)], a1 = pkt[Math.min(pkt.length - 1, i + 1)];
      let nx = -(a1[1] - a0[1]), ny = a1[0] - a0[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      v.push(-B, y, z, B, y, z, B, y + nx * D, z + ny * D, -B, y + nx * D, z + ny * D);
      if (i) for (let q = 0; q < 4; q++) { const a = (i - 1) * 4 + q, b = (i - 1) * 4 + (q + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); }
    });
    let geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(v, 3)); geo.setIndex(ix);
    geo = geo.toNonIndexed(); geo.computeVertexNormals();
    const m = schatten(new T.Mesh(geo, new T.MeshStandardMaterial({ color: '#f4ebe8', roughness: 0.45, side: T.DoubleSide })));
    m.position.set(bx, 0, 0);
    const kopf = schatten(new T.Mesh(box(4.4, 3.4, 5, 0.4), m.material)); kopf.position.set(bx, 15.6, 11.6); kopf.rotation.x = -0.25;
    mik.parent.add(m, kopf); m.position.y = kopf.position.y = 9.75; m.position.z = -17.1; kopf.position.set(bx, 9.75 - 16.2, -17.1 + 10.5); kopf.rotation.x = 0.35;
    return { m, kopf, n: geo.attributes.position.count };
  });

  const anker = (g, ...p0) => { const o = new T.Object3D(); o.position.set(...p0); g.add(o); return o; };
  const marken = {
    knopf: anker(k, dx + 9, dy, 22), deckel: anker(teil.deckel, 14, dy, 14), akku: anker(a, 44, 2, OBEN + 5), xiao: anker(x, 13, 3, OBEN + 2.5),
    geber: anker(d, dx + 5, dy, OBEN + 5), boden: anker(teil.boden, 30, -1.8, 5), schalter: anker(p, 80, 9, OBEN + 1), usb: anker(x, 0, 9.75, OBEN + 3),
  };
  let letzte = -1;
  return {
    wurzel, marken, mik,
    farbe(f) { kunststoff.color.set(f.gehaeuse); hell.color.set(f.knopf); punkt.material.color.set(f.gehaeuse); },
    setze({ auf, winkel, druck, mikX, binderZu }) {
      const l = (v0, v1) => { const u = Math.min(1, Math.max(0, (auf - v0) / (v1 - v0))); return u * u * (3 - 2 * u); };
      teil.knopf.position.z = l(0, 0.55) * 41 - druck * 0.6;
      teil.deckel.position.z = l(0.1, 0.7) * 25;
      teil.akku.position.z = l(0.3, 0.85) * 11;
      teil.xiao.position.z = l(0.4, 0.95) * 7;
      teil.geber.position.z = l(0.4, 0.95) * 4;
      teil.boden.position.z = -l(0.2, 0.8) * 15;
      dreh.rotation.z = achse.rotation.z = -winkel;
      achse.position.z = -druck * 0.6;
      if (auf !== letzte) {
        const h = teil.akku.position.z, z0 = OBEN + 0.5, z1 = OBEN + 2.5 + h;
        rot.setze([[27.6, 7.25, z0 - 0.3], [27.6, 7.25, z0 + 0.8], [28.2, 7.4, (z0 + z1) / 2 + 0.6], [28.8, 8, z1], [30, 8.2, z1]]);
        sw.setze([[27.6, 10.05, z0 - 0.3], [27.6, 10.05, z0 + 0.8], [28.2, 10.3, (z0 + z1) / 2 + 0.6], [28.8, 10.8, z1], [30, 11, z1]]);
        letzte = auf;
      }
      mik.position.x = mikX * 0.55; mik.position.z = -17.1 - mikX * 0.8; mik.visible = mikX < 380;   // kommt schräg von unten an den Sender
      for (const b of binder) {
        b.m.visible = binderZu > 0.01; b.kopf.visible = binderZu > 0.97;
        b.m.geometry.setDrawRange(0, Math.floor((b.n / 6) * binderZu) * 6);
      }
    },
  };
}

// ---------------------------------------------------------------- Empfänger
const RING = { '-1': '#c9a227', 0: '#1a1a1a', 1: '#7a4a1d', 2: '#d22b2b', 3: '#f07f12', 4: '#f3d116', 5: '#2f9e44', 6: '#1f5fbf', 7: '#7b3fb5' };
function ringe(ohm) {
  const e = Math.floor(Math.log10(ohm)) - 2;
  return [...String(Math.round(ohm / 10 ** e))].map((z) => RING[z]).concat(RING[e], RING[1]);
}
function widerstand(t, x, y, z, raster, drehung, ohm, hoch = 0) {
  const c = Math.cos(drehung), s = Math.sin(drehung), at = (u) => [x + u * c, y + u * s];
  const profil = [[0, -3.15], [0.95, -3.1], [1.25, -2.7], [1.25, -1.9], [1.06, -1.5], [1.06, 1.5], [1.25, 1.9], [1.25, 2.7], [0.95, 3.1], [0, 3.15]].map(([r, h]) => new T.Vector2(r, h));
  const zm = z + 1.35 + hoch;
  t.add(new T.LatheGeometry(profil, 20).rotateZ(-HALB), '#6fa6dc', glatt, x, y, zm, 0, 0, drehung);
  ringe(ohm).forEach((f, i) => {
    const u = [-2.3, -1.2, -0.45, 0.3, 2.3][i], r = Math.abs(u) > 2 ? 1.275 : 1.085;
    t.add(new T.CylinderGeometry(r, r, 0.42, 20, 1, true).rotateZ(-HALB), f, glatt, ...at(u), zm, 0, 0, drehung);
  });
  for (const v of [-1, 1]) {
    t.add(new T.CylinderGeometry(0.28, 0.28, raster / 2 - 3, 8).rotateZ(HALB), FARBE.zinn, metall, ...at(v * (raster / 4 + 1.5)), zm, 0, 0, drehung);
    t.add(zyl(0.28, 1.35 + hoch, 8), FARBE.zinn, metall, ...at(v * raster / 2), z + (1.35 + hoch) / 2);
    t.add(zyl(0.85, 0.7, 14, 0.35), FARBE.zinn, metall, ...at(v * raster / 2), z + 0.35);
  }
}

function baueEmpfaenger(teile, oben) {
  const wurzel = new T.Group(), s = new T.Group();
  s.rotation.x = -HALB; s.position.set(-39, 0, 40); wurzel.add(s);
  const kunststoff = new T.MeshStandardMaterial({ color: FARBE.gehaeuse, roughness: 0.48 });
  const hell = new T.MeshStandardMaterial({ color: FARBE.schrift, roughness: 0.42 });
  const PCB = 7, OBEN = 8.6, teil = {};
  const neu = (n) => { teil[n] = new T.Group(); s.add(teil[n]); return teil[n]; };

  neu('boden').add(schatten(new T.Mesh(teile.e_unten, kunststoff)));
  neu('deckel').add(schatten(new T.Mesh(teile.e_deckel, kunststoff)), new T.Mesh(teile.e_schrift, hell));
  const p = neu('platine'), brett = platine(78, 80, 1.6, oben, null); brett.position.z = PCB; p.add(brett);
  const t = new Topf();
  const Y = [8.27, 15.89, 23.51, 31.13, 38.75, 46.37, 53.99, 61.61];
  for (const y of Y) widerstand(t, 35.08, 80 - (y - 1.27), OBEN, 10.16, 0, 330);
  const KETTE = [[60, 10.81, 10000], [64, 18.43, 10000, 10000], [60, 26.05, 220, 120], [64, 33.67, 3000, 15000], [60, 41.29, 1500, 7500], [64, 48.91, 680, 7500], [60, 56.53, 330, 5600], [64, 64.15, 510, 220]];
  for (const [x, y, r1, r2] of KETTE) { widerstand(t, x, 80 - y, OBEN, 7.62, -HALB, r1); if (r2) widerstand(t, x + 0.5, 80 - y, OBEN, 7.62, -HALB, r2, 2.4); }
  // Stiftleisten unter dem XIAO
  for (const v of [-1, 1]) { t.add(box(17.8, 2.5, 2.5, 0.1, 1), FARBE.schwarz, matt, 10.5, 42 + v * 7.62, OBEN + 1.25); for (let i = 0; i < 7; i++) t.add(box(0.64, 0.64, 5, 0.05, 1), FARBE.gold, metall, 2.88 + i * 2.54, 42 + v * 7.62, OBEN + 2.4); }
  p.add(t.fertig());
  // Kabel: innen nachgeführt, außen fest am Gehäuse
  const adern = [new Draht('#ecebe6', 0.6), new Draht('#b8874a', 0.5)];
  adern[0].setze([[15.4, 14.6, OBEN + 3], [17.5, 15.2, OBEN + 3], [21, 17, OBEN + 2.2], [25, 17, OBEN + 0.3]]);
  adern[1].setze([[15.4, 14.2, OBEN + 2.8], [18, 13.2, OBEN + 2.2], [22, 12.5, OBEN + 1.4], [25, 12.4, OBEN + 0.3]]);
  p.add(adern[0].netz, adern[1].netz);
  const innen = new Draht('#1b1a1e', 1.7), KZ = 11.6, KY = 14.7; s.add(innen.netz);
  const aussen = new Draht('#1b1a1e', 1.7, glatt, 90).setze([[-2, KY, KZ], [-14, KY, KZ - 0.5], [-26, KY - 2, 5], [-33, KY - 11, 1.8], [-29, KY - 23, 1.8], [-14, KY - 27, 1.8], [2, KY - 27, 1.8]]);
  teil.boden.add(aussen.netz);
  const stecker = new T.Group(); stecker.position.set(2, KY - 27, 3.4); teil.boden.add(stecker);
  const quer = (g) => g.rotateY(HALB);
  stecker.add(new Topf().add(quer(zyl(2, 7, 24, 3.2)), '#1b1a1e', matt, 3, 0, 0).add(quer(zyl(3.6, 13, 32)), '#1b1a1e', glatt, 12.5, 0, 0).add(quer(zyl(2.6, 1, 32)), FARBE.gold, metall, 19.4, 0, 0)
    .add(quer(zyl(1.75, 9, 28)), FARBE.gold, metall, 24, 0, 0).add(quer(zyl(1.76, 0.6, 28)), '#111', matt, 28.6, 0, 0).add(quer(zyl(1.75, 1.8, 28, 1.2)), FARBE.gold, metall, 29.8, 0, 0)
    .add(quer(zyl(1.2, 1, 28, 1.7)), FARBE.gold, metall, 31.2, 0, 0).add(quer(zyl(1.7, 1.6, 28, 0.6)), FARBE.gold, metall, 32.5, 0, 0).fertig());

  const x = neu('xiao'), xm = xiao(); xm.position.set(10.5, 42, OBEN + 2.5); x.add(xm);

  const k = neu('relais'), kt = new Topf(), lampen = [];
  const name = textbild(256, 200, (c) => { c.fillStyle = '#c9c7cc'; c.textAlign = 'center'; c.font = '38px Helvetica, Arial, sans-serif'; c.fillText('AQY212EH', 128, 112); });
  const BIT = [7, 6, 0, 5, 4, 3, 2, 1];     // K1…K8 -> Bit, wie im Layout
  Y.forEach((y, i) => {
    kt.add(box(6.4, 5, 3.4, 0.25), '#1d1b20', matt, 47.81, 80 - y, OBEN + 2.3);
    for (const u of [-1, 1]) for (const v of [-1, 1]) kt.add(box(0.9, 1.2, 0.25, 0.05, 1), FARBE.zinn, metall, 47.81 + u * 3.5, 80 - y + v * 1.27, OBEN + 2.2).add(box(0.25, 0.8, 3.2, 0.05, 1), FARBE.zinn, metall, 47.81 + u * 3.85, 80 - y + v * 1.27, OBEN + 0.7);
    kt.add(zyl(0.38, 0.06, 14), '#58545c', matt, 45.5, 80 - y + 1.6, OBEN + 4.01);
    k.add(aufkleber(6, 4.7, name, 47.81, 80 - y, OBEN + 4.03));
    const l = new T.Mesh(box(6.5, 5.1, 3.5, 0.27), new T.MeshBasicMaterial({ color: FARBE.relaisAn, transparent: true, opacity: 0, depthWrite: false }));
    l.position.set(47.81, 80 - y, OBEN + 2.3); k.add(l); lampen[BIT[i]] = l;
  });
  k.add(kt.fertig());

  const sch = neu('schrauben'), st = new Topf();
  for (const [a, b] of [[3.5, 3.5], [74.5, 3.5], [3.5, 76.5], [74.5, 76.5]]) st.add(zyl(2.8, 1.8, 28, 2.6), FARBE.zinn, metall, a, b, OBEN + 0.95).add(zyl(1.25, 0.2, 6), '#26242a', matt, a, b, OBEN + 1.8).add(zyl(1.45, 7, 18), FARBE.zinn, metall, a, b, OBEN - 3.4);
  sch.add(st.fertig());

  const anker = (g, ...p0) => { const o = new T.Object3D(); o.position.set(...p0); g.add(o); return o; };
  const marken = {
    deckel: anker(teil.deckel, 72, 8, 20.6), relais: anker(k, 50, 66, OBEN + 3), kette: anker(p, 64, 31, OBEN + 3), xiao: anker(x, 13, 40, OBEN + 5.4), boden: anker(teil.boden, 70, -2.6, 9), kabel: anker(teil.boden, -33, KY - 12, 3),
  };
  let letzte = -1;
  return {
    wurzel, marken,
    farbe(f) { kunststoff.color.set(f.gehaeuse); hell.color.set(f.knopf); },
    setze({ auf, ohneDeckel, code, leuchten }) {
      const l = (v0, v1) => { const u = Math.min(1, Math.max(0, (auf - v0) / (v1 - v0))); return u * u * (3 - 2 * u); };
      teil.deckel.position.set(ohneDeckel * 260, 0, l(0, 0.6) * 82 + Math.sin(Math.min(1, ohneDeckel * 3) * HALB) * 9);
      teil.deckel.visible = ohneDeckel < 0.98;
      teil.schrauben.position.z = l(0.15, 0.75) * 46;
      teil.platine.position.z = l(0.25, 0.85) * 15;
      teil.relais.position.z = l(0.25, 0.85) * 15 + l(0.5, 1) * 9;
      teil.xiao.position.z = l(0.25, 0.85) * 15 + l(0.45, 0.95) * 11;
      teil.boden.position.z = -l(0.2, 0.8) * 8;
      if (auf !== letzte) {
        const b = teil.boden.position.z, q = teil.platine.position.z;
        innen.setze([[-2.4, KY, KZ + b], [2, KY, KZ + b], [8, KY, (KZ + b + KZ + q) / 2], [12.5, KY, KZ + q], [15.6, KY - 0.2, KZ + q]]);
        letzte = auf;
      }
      lampen.forEach((m, bit) => { m.material.opacity = (code >> bit) & 1 ? 0 : leuchten * 0.8; m.visible = m.material.opacity > 0.01; });
    },
  };
}

export async function ladeModelle() {
  const [teile, sOben, sUnten, eOben] = await Promise.all([ladeTeile(), ladeBild('sender_stab.webp'), ladeBild('sender_stab-unten.webp'), ladeBild('empfaenger.webp')]);
  return { sender: baueSender(teile, sOben, sUnten), empfaenger: baueEmpfaenger(teile, eOben) };
}
