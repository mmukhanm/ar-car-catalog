import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createMaterialSets } from './materials.js';

// Процедурная модель автомобиля с обтекаемым кузовом.
// Кузов — гладкая поверхность, «натянутая» на поперечные сечения (loft) по реальным габаритам модели:
// линия капота, пояс, крыша, лобовое и заднее стёкла, арки колёс, скругления в плане.
// Из той же поверхности вырезаются двери, капот и крышка багажника — поэтому они открываются.
// Оси: +X — вперёд, +Y — вверх, +Z — правый борт. Единицы — метры.

const TYPE = {
  sedan: { fo: 0.95, aOff: 0.5, wsRun: 1.05, hoodF: 0.5, belt: 0.655, deck: 0.68, cargo: 0, rake: 0, ghIn: 0.13, roofCrown: 0.03 },
  crossover: { fo: 0.9, aOff: 0.45, wsRun: 0.85, hoodF: 0.57, belt: 0.62, deck: 0, cargo: 0.45, rake: 0.3, ghIn: 0.1, roofCrown: 0.025 },
  suv: { fo: 0.88, aOff: 0.35, wsRun: 0.66, hoodF: 0.6, belt: 0.62, deck: 0, cargo: 0.44, rake: 0.14, ghIn: 0.07, roofCrown: 0.02 },
};

const geoCache = new Map();
const rbox = (x, y, z, r = 0.02) => {
  const k = `r${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)},${r}`;
  if (!geoCache.has(k)) geoCache.set(k, new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.01, y / 2.01, z / 2.01)));
  return geoCache.get(k);
};
const clamp01 = (t) => Math.min(1, Math.max(0, t));

// ---------- Поверхность по сечениям ----------
// xs — станции вдоль X (по убыванию); sec(x) -> массив точек [z, y] (правая половина); [j0..j1] — диапазон точек сечения.
function loftPatch(xs, sec, j0, j1, mirror) {
  const pos = [], nrm = [], idx = [];
  const e = 0.004;
  const nj = j1 - j0 + 1;
  for (const x of xs) {
    const s = sec(x), sa = sec(x + e), sb = sec(x - e);
    for (let j = j0; j <= j1; j++) {
      const [z, y] = s[j];
      const du = new THREE.Vector3(2 * e, sa[j][1] - sb[j][1], sa[j][0] - sb[j][0]);
      const jp = Math.min(j + 1, s.length - 1), jm = Math.max(j - 1, 0);
      const dv = new THREE.Vector3(0, s[jp][1] - s[jm][1], s[jp][0] - s[jm][0]);
      const n = new THREE.Vector3().crossVectors(du, dv);
      if (n.lengthSq() < 1e-12) n.set(0, 1, 0);
      n.normalize();
      if (mirror) { pos.push(x, y, -z); nrm.push(n.x, n.y, -n.z); } else { pos.push(x, y, z); nrm.push(n.x, n.y, n.z); }
    }
  }
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < nj - 1; j++) {
      const a = i * nj + j, b = (i + 1) * nj + j, c = (i + 1) * nj + j + 1, d = i * nj + j + 1;
      if (mirror) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}
// Плоская заглушка торца по контуру сечения (обе половины)
function capGeo(x, s, dir) {
  const pts = [...s, ...s.slice().reverse().map(([z, y]) => [-z, y])];
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const pos = [x, cy, 0], nrm = [dir, 0, 0], idx = [];
  pts.forEach(([z, y]) => { pos.push(x, y, z); nrm.push(dir, 0, 0); });
  for (let i = 1; i < pts.length; i++) idx.push(0, i, i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (Math.sign(g.attributes.normal.getX(0)) !== Math.sign(dir)) {
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
    g.setIndex(idx);
  }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}
const range = (a, b, step) => {
  const n = Math.max(1, Math.ceil((b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => b - ((b - a) * i) / n);
};

export function buildCar(car) {
  const st = car.style;
  const mats = createMaterialSets(st);
  const T = TYPE[car.category];
  const isSedan = car.category === 'sedan';
  const L = car.dims.L / 1000, W = car.dims.W / 1000, H = car.dims.H / 1000, WB = car.dims.WB / 1000, GC = car.dims.GC / 1000;
  const R = st.wheelR, Ra = R * 1.13;

  const xf = L / 2 - T.fo, xr = xf - WB;
  const yb0 = GC + 0.03, floorY = yb0 + 0.14;
  const hoodF = H * T.hoodF, belt = H * T.belt, cowl = belt, roofY = H - 0.01;
  const xa = xf - T.aOff, xWs = xa - T.wsRun;
  const xc = xr + Ra + 0.04;
  const xb = Math.max(xa - 1.08, xc + 0.85);
  const deck = H * T.deck, xDeck = xr - 0.62;
  const xg1 = isSedan ? xDeck : -L / 2 + 0.05; // конец «оранжереи» (стёкла/крыша)
  const xRoofR = isSedan ? xr + 0.2 : xg1 + T.rake;
  const cargoY = isSedan ? floorY + 0.2 : H * T.cargo;
  const tumble = 0.03, bulge = 0.018;
  const darkRoof = car.id === 'rangerover' || car.id === 'rox01';

  // ---------- Профили ----------
  const yb = (x) => {
    let y = yb0;
    const fA = xf + Ra, rA = xr - Ra;
    if (x > fA) y = yb0 + 0.2 * Math.pow((x - fA) / (L / 2 - fA), 2);
    if (x < rA) y = yb0 + 0.2 * Math.pow((rA - x) / (rA + L / 2), 2);
    for (const xw of [xf, xr]) {
      const dx = Math.abs(x - xw);
      if (dx < Ra) y = Math.max(y, R + Math.sqrt(Ra * Ra - dx * dx) * 0.98);
    }
    return y;
  };
  const beltR = belt + (isSedan ? 0.04 : 0.025);
  const yt = (x) => {
    let y;
    if (x >= xa) {
      const t = (x - xa) / (L / 2 - xa);
      y = THREE.MathUtils.lerp(cowl, hoodF, t) + 0.025 * Math.sin(Math.PI * t);
      if (x > L / 2 - 0.2) y -= 0.1 * Math.pow((x - (L / 2 - 0.2)) / 0.2, 2);
    } else if (x >= xc) {
      y = THREE.MathUtils.lerp(beltR, belt, (x - xc) / (xa - xc));
    } else if (isSedan) {
      y = x >= xDeck ? THREE.MathUtils.lerp(deck, beltR, (x - xDeck) / (xc - xDeck)) : deck - 0.03 * Math.pow((xDeck - x) / (xDeck + L / 2), 2);
      if (x < -L / 2 + 0.16) y -= 0.07 * Math.pow((-L / 2 + 0.16 - x) / 0.16, 2);
    } else {
      y = beltR;
      if (x < -L / 2 + 0.1) y -= 0.04 * Math.pow((-L / 2 + 0.1 - x) / 0.1, 2);
    }
    return y;
  };
  const hw = (x) => {
    const e = clamp01((Math.abs(x) - (L / 2 - 0.5)) / 0.5);
    return (W / 2 - 0.01) * (1 - (x > 0 ? 0.11 : 0.07) * e * e);
  };
  // Сечение нижней части кузова: 14 точек от низа по центру до верха по центру
  // 0..4 — днище и порог, 4..9 — боковина, 9..12 — «плечо», 12..13 — верх (капот/крышка багажника)
  const lower = (x) => {
    const b = yb(x), t = yt(x), w = hw(x), h = t - b;
    const r1 = Math.min(0.07, h * 0.25), r2 = Math.min(isSedan ? 0.11 : 0.085, h * 0.3);
    const p = [[0, b], [w - r1, b]];
    for (const a of [-60, -30]) { const r = THREE.MathUtils.degToRad(a); p.push([w - r1 + r1 * Math.cos(r), b + r1 + r1 * Math.sin(r)]); }
    p.push([w, b + r1]);
    for (const k of [0.2, 0.4, 0.6, 0.8]) p.push([w - tumble * k + bulge * Math.sin(Math.PI * k), b + r1 + (h - r1 - r2) * k]);
    p.push([w - tumble, t - r2]);
    for (const a of [30, 60]) { const r = THREE.MathUtils.degToRad(a); p.push([w - tumble - r2 + r2 * Math.cos(r), t - r2 + r2 * Math.sin(r)]); }
    p.push([w - tumble - r2, t]);
    p.push([0, t + 0.012]);
    return p;
  };
  // Линия крыши
  const yr = (x) => {
    if (x >= xWs) return THREE.MathUtils.lerp(yt(xa), roofY - 0.01, Math.pow(clamp01((xa - x) / (xa - xWs)), 0.8));
    if (x >= xRoofR) return roofY - 0.01 + 0.01 * Math.sin((Math.PI * (xWs - x)) / (xWs - xRoofR));
    return THREE.MathUtils.lerp(roofY - 0.01, yt(xg1), Math.pow(clamp01((xRoofR - x) / (xRoofR - xg1)), isSedan ? 1.25 : 1.1));
  };
  // Сечение «оранжереи»: 0..2 — боковое стекло, 2..5 — крыша / лобовое / заднее стекло
  const upper = (x) => {
    const t = yt(x), r = yr(x), w = hw(x);
    const r2 = Math.min(isSedan ? 0.11 : 0.085, (t - yb(x)) * 0.3);
    const zB = w - tumble - r2 * 0.75;
    const f = clamp01((r - t) / (roofY - t));
    const zR = zB - T.ghIn * f;
    const crown = T.roofCrown * f;
    return [[zB, t], [zB - T.ghIn * f * 0.45 + 0.012 * f, (t + r) / 2], [zR, r], [zR - 0.07 * f, r + crown * 0.45], [zR * 0.5, r + crown * 0.9], [0, r + crown]];
  };

  const root = new THREE.Group();
  root.name = car.id;
  const body = new THREE.Group();
  root.add(body);

  const mesh = (geo, key, parent = body) => {
    const m = new THREE.Mesh(geo, mats.real[key]);
    m.userData.mat = key;
    parent.add(m);
    return m;
  };
  const rb = (sx, sy, sz, x, y, z, key, parent, r) => {
    const m = mesh(rbox(sx, sy, sz, r), key, parent);
    m.position.set(x, y, z);
    return m;
  };
  const beam = (a, b, r, key, parent) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const m = mesh(new THREE.CylinderGeometry(r, r, va.distanceTo(vb), 6), key, parent);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    return m;
  };
  // Патч на обе стороны (или на одну: side = 1 / -1)
  const both = (xs, sec, j0, j1, key, parent = body, offset = null, side = 0) => {
    if (xs.length < 2) return;
    for (const mirror of side ? [side < 0] : [false, true]) {
      const g = loftPatch(xs, sec, j0, j1, mirror);
      if (offset) g.translate(-offset.x, -offset.y, -offset.z);
      mesh(g, key, parent);
    }
  };

  // Станции: плотнее у арок и на концах
  const S = 0.06;
  const arch = (xw) => Array.from({ length: 11 }, (_, i) => xw + Ra - (2 * Ra * i) / 10);
  const stations = (a, b) => {
    const xs = new Set(range(a, b, S).map((v) => +v.toFixed(4)));
    for (const xw of [xf, xr]) for (const v of [...arch(xw), xw + Ra + 0.004, xw - Ra - 0.004]) if (v > a && v < b) xs.add(+v.toFixed(4));
    for (const v of [L / 2 - 0.03, L / 2 - 0.08, -L / 2 + 0.03, -L / 2 + 0.08]) if (v > a && v < b) xs.add(v);
    return [...xs].sort((p, q) => q - p);
  };

  const sillKey = isSedan ? 'trim' : 'black';
  // ---------- Нижняя часть кузова ----------
  const xHoodF = L / 2 - 0.1;
  const front = stations(xa, L / 2);
  both(front, lower, 0, 4, isSedan ? 'paint' : 'trim');
  both(front, lower, 4, 12, 'paint');
  both(stations(xHoodF, L / 2), lower, 12, 13, 'paint');
  mesh(capGeo(L / 2, lower(L / 2), 1), 'paint');
  both(stations(xc, xa), lower, 0, 4, sillKey);
  const rear = stations(-L / 2, xc);
  both(rear, lower, 0, 4, isSedan ? 'paint' : 'trim');
  both(rear, lower, 4, 12, 'paint');
  mesh(capGeo(-L / 2, lower(-L / 2), -1), 'paint');
  const xTrunk1 = -L / 2 + 0.06;
  if (isSedan) both(stations(-L / 2, xTrunk1), lower, 12, 13, 'paint');
  else both(stations(-L / 2, xg1), lower, 12, 13, 'paint');
  if (!isSedan) {
    const archTrim = new THREE.RingGeometry(Ra - 0.005, Ra + 0.05, 20, 1, 0, Math.PI);
    for (const x of [xf, xr]) for (const sgn of [-1, 1]) {
      const a = mesh(archTrim, 'black');
      a.position.set(x, R, sgn * (hw(x) + 0.004));
      if (sgn < 0) a.rotation.y = Math.PI;
    }
  }
  const liner = new THREE.CylinderGeometry(Ra - 0.01, Ra - 0.01, W - 0.1, 16, 1, true, Math.PI / 2, Math.PI);
  liner.rotateX(Math.PI / 2);
  for (const x of [xf, xr]) mesh(liner, 'black').position.set(x, R, 0);
  rb(xa - xDeck, 0.06, W - 0.16, (xa + xDeck) / 2, floorY - 0.03, 0, 'interior', body, 0.02);

  // ---------- «Оранжерея»: крыша, стёкла, стойки ----------
  const gh = stations(xg1, xa).filter((x) => x <= xa && x >= xg1);
  for (const v of [xWs, xRoofR, xb, xc]) if (!gh.includes(v)) gh.push(v);
  gh.sort((p, q) => q - p);
  const ghRange = (a, b) => gh.filter((x) => x >= a - 1e-6 && x <= b + 1e-6);
  both(ghRange(xWs, xa), upper, 2, 5, 'glass');
  both(ghRange(xRoofR, xWs), upper, 2, 5, darkRoof ? 'black' : 'paint');
  if (isSedan) both(ghRange(xg1, xc), upper, 0, 2, 'paint');
  else {
    const xD = xg1 + Math.max(0.1, T.rake * 0.8);
    both(ghRange(xD, xc), upper, 0, 2, 'glass');
    both(ghRange(xg1, xD), upper, 0, 2, darkRoof ? 'black' : 'paint');
  }
  for (const sgn of [-1, 1]) {
    const pts = ghRange(xWs, xa).map((x) => { const u = upper(x); return new THREE.Vector3(x, (u[2][1] + u[3][1]) / 2, (sgn * (u[2][0] + u[3][0])) / 2); });
    for (let i = 0; i < pts.length - 1; i++) beam(pts[i].toArray(), pts[i + 1].toArray(), 0.028, darkRoof ? 'black' : 'paint');
    const u = upper(xb);
    beam([xb, u[0][1], sgn * (u[0][0] - 0.01)], [xb, u[2][1], sgn * (u[2][0] - 0.005)], 0.035, 'black');
  }
  if (car.category === 'suv') {
    for (const sgn of [-1, 1]) {
      const pts = ghRange(xRoofR + 0.1, xWs - 0.15);
      if (pts.length < 2) continue;
      const a = upper(pts[0]), b = upper(pts[pts.length - 1]);
      beam([pts[0], a[3][1] + 0.05, sgn * a[3][0]], [pts[pts.length - 1], b[3][1] + 0.05, sgn * b[3][0]], 0.018, 'trim');
    }
  }

  // ---------- Двери ----------
  const doors = {};
  const makeDoor = (key, xFront, xRear, sgn, isFront) => {
    const pivot = new THREE.Group();
    const zh = hw(xFront) - 0.02;
    pivot.position.set(xFront, 0, sgn * zh);
    body.add(pivot);
    const xs = stations(xRear + 0.005, xFront - 0.005).filter((x) => x >= xRear + 0.004 && x <= xFront - 0.004);
    const off = pivot.position.clone();
    if (!isSedan) { both(xs, lower, 4, 5, 'black', pivot, off, sgn); both(xs, lower, 5, 12, 'paint', pivot, off, sgn); }
    else both(xs, lower, 4, 12, 'paint', pivot, off, sgn);
    both(xs, upper, 0, 2, 'glass', pivot, off, sgn);
    const top = xs.map((x) => { const u = upper(x); return [x - xFront, u[2][1], sgn * u[2][0] - sgn * zh]; });
    for (let i = 0; i < top.length - 1; i++) beam(top[i], top[i + 1], 0.016, 'black', pivot);
    for (const x of [xs[0], xs[xs.length - 1]]) {
      const s = lower(x);
      beam([x - xFront, s[4][1], sgn * (s[4][0] + 0.002) - sgn * zh], [x - xFront, s[12][1], sgn * (s[12][0] + 0.002) - sgn * zh], 0.004, 'black', pivot);
    }
    const len = xFront - xRear;
    const sm = lower((xFront + xRear) / 2);
    rb(len - 0.08, belt - yb0 - 0.12, 0.03, -len / 2, (belt + yb0) / 2 + 0.02, -sgn * 0.06, 'interior', pivot, 0.012);
    rb(len * 0.55, 0.05, 0.09, -len / 2, belt - 0.22, -sgn * 0.11, 'interior', pivot, 0.02);
    const hx = xRear + 0.24, hs = lower(hx);
    rb(0.17, 0.028, 0.02, hx - xFront, belt - 0.09, sgn * (hs[8][0] + 0.006) - sgn * zh, 'chrome', pivot, 0.01);
    rb(len - 0.02, 0.014, 0.02, -len / 2, sm[12][1] + 0.004, sgn * (sm[12][0] - 0.01) - sgn * zh, 'chrome', pivot, 0.006);
    if (isFront) {
      const mx = xFront - 0.12, ms = lower(mx);
      const mz = sgn * (ms[11][0] + 0.12) - sgn * zh;
      rb(0.16, 0.12, 0.2, mx - xFront - 0.02, belt + 0.07, mz, darkRoof ? 'black' : 'paint', pivot, 0.04);
      rb(0.03, 0.09, 0.16, mx - xFront - 0.1, belt + 0.07, mz, 'black', pivot, 0.01);
      rb(0.05, 0.04, 0.06, mx - xFront, belt + 0.03, mz - sgn * 0.08, 'black', pivot, 0.01);
    }
    doors[key] = { obj: pivot, axis: 'y', angle: sgn < 0 ? -1.1 : 1.1 };
  };
  makeDoor('doorFL', xa, xb + 0.005, -1, true);
  makeDoor('doorFR', xa, xb + 0.005, 1, true);
  makeDoor('doorRL', xb - 0.005, xc, -1, false);
  makeDoor('doorRR', xb - 0.005, xc, 1, false);

  // ---------- Капот и моторный отсек ----------
  const hood = new THREE.Group();
  hood.position.set(xa, yt(xa), 0);
  body.add(hood);
  both(stations(xa + 0.01, xHoodF).filter((x) => x <= xHoodF && x >= xa + 0.01), lower, 12, 13, 'paint', hood, hood.position);
  {
    const bay = (x) => yt(x) - 0.3;
    const x1 = xa + 0.06, x2 = L / 2 - 0.2, ex = (x1 + x2) / 2;
    rb(x2 - x1, 0.02, 2 * hw(ex) - 0.3, ex, bay(ex), 0, 'bay', body, 0.005);
    const top = yt(ex) - 0.05;
    rb(0.55, top - bay(ex) - 0.04, 0.6, ex, (top + bay(ex)) / 2 - 0.02, 0, 'engine', body, 0.04);
    rb(0.5, 0.03, 0.46, ex, top - 0.035, 0, isSedan ? 'trim' : 'engine', body, 0.012);
    const cap = new THREE.CylinderGeometry(0.035, 0.035, 0.05, 14);
    mesh(cap, 'accentY').position.set(ex + 0.1, top - 0.03, 0.12);
    mesh(cap, 'accentB').position.set(ex + 0.18, yt(ex + 0.18) - 0.09, hw(ex) - 0.3);
    rb(0.25, 0.17, 0.18, ex - 0.12, yt(ex - 0.12) - 0.15, -(hw(ex) - 0.32), 'black', body, 0.015);
    const strut = new THREE.CylinderGeometry(0.07, 0.07, 0.12, 16);
    for (const sgn of [-1, 1]) mesh(strut, 'trim').position.set(xf - 0.02, yt(xf) - 0.14, sgn * (hw(xf) - 0.2));
  }

  // ---------- Решётка, оптика ----------
  const xF = L / 2 + 0.008;
  const faceLo = yb(L / 2) + 0.03, faceHi = yt(L / 2) - 0.02, faceH = faceHi - faceLo, wF = hw(L / 2);
  const grille = st.grille;
  if (grille === 'closed') {
    rb(0.02, 0.04, wF * 1.1, xF, faceHi - 0.05, 0, 'black', body, 0.01);
  } else if (grille === 'spindle') {
    const sh = new THREE.Shape([[-0.42, 0.5], [0.42, 0.5], [0.3, 0.05], [0.5, -0.5], [-0.5, -0.5], [-0.3, 0.05]].map((p) => new THREE.Vector2(p[0] * wF * 1.35, p[1] * faceH * 0.95)));
    const m = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false }), 'black');
    m.rotation.y = Math.PI / 2;
    m.position.set(xF - 0.005, faceLo + faceH * 0.48, 0);
    for (let i = 0; i < 7; i++) rb(0.01, 0.012, wF * 0.95, xF + 0.02, faceLo + faceH * 0.08 + (i * faceH * 0.8) / 6, 0, 'chrome', body, 0.004);
  } else {
    const gw = { wide: 1.35, tiger: 0.9, hammer: 0.6, parametric: 1.4, boxy: 1.25, mesh: 1.15 }[grille] ?? 1.1;
    const gh2 = { wide: 0.5, tiger: 0.35, hammer: 0.22, parametric: 0.75, boxy: 0.7, mesh: 0.5 }[grille] ?? 0.5;
    const gy = grille === 'tiger' || grille === 'hammer' ? faceHi - (faceH * gh2) / 2 - 0.03 : faceLo + faceH * 0.45;
    rb(0.03, faceH * gh2, wF * gw, xF, gy, 0, 'black', body, 0.03);
    if (grille === 'boxy' || grille === 'mesh' || grille === 'parametric') {
      const n = grille === 'boxy' ? 3 : 6;
      for (let i = 0; i < n; i++) rb(0.01, 0.01, wF * gw - 0.06, xF + 0.017, gy - (faceH * gh2) / 2 + ((i + 1) * faceH * gh2) / (n + 1), 0, grille === 'mesh' ? 'trim' : 'chrome', body, 0.004);
    }
    if (grille === 'tiger') rb(0.02, 0.02, wF * 0.95, xF + 0.004, gy + (faceH * gh2) / 2 + 0.01, 0, 'chrome', body, 0.008);
  }
  rb(0.04, Math.max(0.05, faceH * 0.18), wF * 1.2, xF - 0.01, faceLo + faceH * 0.08, 0, 'black', body, 0.02);
  if (!isSedan) rb(0.03, 0.03, wF * 0.9, xF - 0.02, faceLo - 0.02, 0, 'chrome', body, 0.01);
  const lights = st.lights, hy = faceHi - 0.05;
  for (const sgn of [-1, 1]) {
    const zc = sgn * (wF - 0.22);
    if (lights === 'square') rb(0.03, 0.12, 0.28, xF, hy - 0.04, zc, 'headlight', body, 0.02);
    else if (lights === 'slim') rb(0.03, 0.035, 0.42, xF, hy, sgn * (wF - 0.25), 'headlight', body, 0.012);
    else if (lights === 'boomerang') { rb(0.03, 0.04, 0.32, xF, hy, zc, 'headlight', body, 0.015); rb(0.03, 0.2, 0.04, xF, hy - 0.11, sgn * (wF - 0.08), 'headlight', body, 0.015); }
    else rb(0.03, 0.055, 0.36, xF, hy - 0.01, zc, 'headlight', body, 0.02);
  }
  if (lights === 'bar') rb(0.02, 0.02, wF * 1.7, xF + 0.004, hy + 0.035, 0, 'headlight', body, 0.008);

  // ---------- Багажник / дверь багажа ----------
  const trunk = new THREE.Group();
  body.add(trunk);
  const tail = st.tail;
  const xR = -L / 2 - 0.008;
  if (isSedan) {
    trunk.position.set(xDeck, yt(xDeck), 0);
    both(stations(xTrunk1, xDeck - 0.01).filter((x) => x <= xDeck - 0.01 && x >= xTrunk1), lower, 12, 13, 'paint', trunk, trunk.position);
    both(ghRange(xg1, xRoofR), upper, 2, 5, 'glass');
    rb(0.03, 0.01, 2 * hw(xTrunk1) * 0.7, xTrunk1 + 0.02 - xDeck, yt(xTrunk1) + 0.01 - trunk.position.y, 0, 'paint', trunk, 0.004);
    rb(xDeck + L / 2 - 0.2, 0.02, W - 0.3, (xDeck - L / 2) / 2, deck - 0.4, 0, 'bay', body, 0.005);
    const ty = yt(-L / 2) - 0.08, wr = hw(-L / 2);
    if (tail !== 'split') rb(0.02, tail === 'slim' ? 0.022 : 0.035, wr * 1.75, xR, ty + 0.02, 0, 'taillight', body, 0.008);
    for (const sgn of [-1, 1]) rb(0.03, 0.07, 0.34, xR, ty, sgn * (wr - 0.2), 'taillight', body, 0.02);
  } else {
    trunk.position.set(xRoofR, yr(xRoofR), 0);
    both(ghRange(xg1, xRoofR), upper, 2, 5, 'glass', trunk, trunk.position);
    const wr = hw(-L / 2), top = yt(-L / 2) - 0.01, bot = cargoY;
    rb(0.04, top - bot, wr * 1.86, xR - xRoofR, (top + bot) / 2 - trunk.position.y, 0, 'paint', trunk, 0.03);
    rb(0.05, 0.03, wr * 1.6, xg1 - xRoofR + 0.02, 0.01, 0, darkRoof ? 'black' : 'paint', trunk, 0.012);
    const ly = top - 0.06 - trunk.position.y;
    if (tail !== 'split') rb(0.02, tail === 'slim' ? 0.022 : 0.035, wr * 1.7, xR - xRoofR - 0.012, ly, 0, 'taillight', trunk, 0.008);
    for (const sgn of [-1, 1]) rb(0.03, 0.08, 0.3, xR - xRoofR - 0.01, ly - 0.03, sgn * (wr - 0.17), 'taillight', trunk, 0.02);
    rb(xr - 0.35 + L / 2, 0.02, W - 0.3, (xr - 0.35 - L / 2) / 2 + 0.02, cargoY, 0, 'interior', body, 0.005);
  }
  rb(0.05, 0.08, hw(-L / 2) * 1.6, xR + 0.01, yb(-L / 2) + 0.08, 0, isSedan ? 'black' : 'trim', body, 0.02);

  // ---------- Колёса ----------
  const wheels = [];
  const tireW = THREE.MathUtils.clamp(R * 0.68, 0.22, 0.29);
  const tireG = new THREE.LatheGeometry([[R * 0.7, -tireW / 2], [R - 0.035, -tireW / 2], [R - 0.005, -tireW / 2 + 0.03], [R, 0], [R - 0.005, tireW / 2 - 0.03], [R - 0.035, tireW / 2], [R * 0.7, tireW / 2]].map((p) => new THREE.Vector2(...p)), 36);
  tireG.rotateX(Math.PI / 2);
  const dishG = new THREE.LatheGeometry([[0.001, -0.05], [R * 0.3, -0.04], [R * 0.66, -0.008], [R * 0.71, 0]].map((p) => new THREE.Vector2(...p)), 32);
  dishG.rotateX(Math.PI / 2);
  const lipG = new THREE.TorusGeometry(R * 0.69, 0.014, 6, 36);
  const hubG = new THREE.CylinderGeometry(R * 0.13, R * 0.15, 0.03, 16);
  hubG.rotateX(Math.PI / 2);
  const discG = new THREE.CylinderGeometry(R * 0.52, R * 0.52, 0.025, 24);
  discG.rotateX(Math.PI / 2);
  const n = st.spokes;
  const spokeShape = new THREE.Shape([[R * 0.12, -0.03], [R * 0.66, -0.022], [R * 0.66, 0.022], [R * 0.12, 0.03]].map((p) => new THREE.Vector2(p[0], p[1] * (n > 6 ? 0.6 : 1))));
  const spokeG = new THREE.ExtrudeGeometry(spokeShape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 1 });
  for (const [x, sgn, id] of [[xf, -1, 'FL'], [xf, 1, 'FR'], [xr, -1, 'RL'], [xr, 1, 'RR']]) {
    const g = new THREE.Group();
    g.position.set(x, R, sgn * (W / 2 - tireW / 2 - 0.025));
    body.add(g);
    const caliper = rb(0.12, 0.08, 0.05, 0, 0, 0, 'caliper', g, 0.015);
    caliper.position.set(-R * 0.3, R * 0.3, sgn * 0.02);
    const spin = new THREE.Group();
    g.add(spin);
    mesh(tireG, 'tire', spin);
    const zo = sgn * (tireW / 2 - 0.005);
    const dish = mesh(dishG, 'brake', spin);
    dish.position.z = zo;
    if (sgn < 0) dish.rotation.y = Math.PI;
    mesh(discG, 'brake', spin);
    mesh(lipG, 'rim', spin).position.z = zo;
    mesh(hubG, 'chrome', spin).position.z = zo;
    for (let i = 0; i < n; i++) {
      const s = mesh(spokeG, 'rim', spin);
      s.rotation.z = (i / n) * Math.PI * 2;
      s.position.z = sgn > 0 ? zo - 0.012 : zo - 0.008;
    }
    wheels.push({ group: g, spin, id, sgn });
  }

  // ---------- Салон ----------
  const interior = new THREE.Group();
  body.add(interior);
  const driverZ = -(W / 2) * 0.42;
  rb(0.55, cowl - floorY - 0.15, W - 0.2, xa - 0.22, (cowl + floorY + 0.15) / 2 - 0.03, 0, 'dash', interior, 0.06);
  rb(0.35, 0.06, W - 0.2, xa - 0.45, cowl - 0.05, 0, 'dash', interior, 0.03);
  const scr = rb(0.015, 0.13, 0.8, xa - 0.6, cowl + 0.02, driverZ + 0.32, 'screen', interior, 0.006);
  scr.rotation.z = -0.15;
  rb(0.03, 0.08, W * 0.45, xa - 0.5, cowl - 0.2, 0.1, 'trim', interior, 0.01);
  {
    const sw = new THREE.Group();
    sw.position.set(xa - 0.72, cowl - 0.08, driverZ);
    sw.rotation.z = 0.35;
    interior.add(sw);
    const rim = mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 32), 'dash', sw);
    rim.rotation.y = Math.PI / 2;
    for (const a of [0, Math.PI * 0.75, Math.PI * 1.25]) {
      const sp = rb(0.02, 0.16, 0.035, 0, 0, 0, 'trim', sw, 0.008);
      sp.rotation.x = a;
      sp.translateY(-0.085);
    }
    rb(0.05, 0.1, 0.11, 0, 0, 0, 'trim', sw, 0.03);
    beam([0, 0, 0], [0.3, -0.1, 0], 0.025, 'trim', sw);
  }
  const seat = (x, cy, z, w) => {
    rb(0.52, 0.13, w, x, cy, z, 'seat', interior, 0.05);
    const back = rb(0.14, 0.64, w * 0.95, x - 0.28, cy + 0.34, z, 'seat', interior, 0.06);
    back.rotation.z = 0.2;
    const head = rb(0.09, 0.17, Math.min(w * 0.5, 0.26), x - 0.36, cy + 0.74, z, 'seat', interior, 0.04);
    head.rotation.z = 0.2;
    rb(0.4, cy - floorY - 0.06, w * 0.8, x + 0.05, (cy + floorY) / 2 - 0.03, z, 'trim', interior, 0.02);
  };
  const frontSeatX = xb + 0.25, frontCushY = floorY + 0.26;
  seat(frontSeatX, frontCushY, driverZ, 0.52);
  seat(frontSeatX, frontCushY, -driverZ, 0.52);
  const rearCushY = isSedan ? floorY + 0.27 : Math.max(cargoY + 0.08, floorY + 0.3);
  const rearX = xc + (isSedan ? 0.05 : 0.02);
  rb(0.52, 0.13, W - 0.3, rearX, rearCushY, 0, 'seat', interior, 0.05);
  const rbk = rb(0.14, 0.6, W - 0.3, rearX - 0.28, rearCushY + 0.33, 0, 'seat', interior, 0.06);
  rbk.rotation.z = 0.22;
  for (const z of [-0.45, 0, 0.45].map((k) => (k * (W - 0.3)) / 1.4)) {
    const hr = rb(0.09, 0.15, 0.24, rearX - 0.36, rearCushY + (isSedan ? 0.6 : 0.7), z, 'seat', interior, 0.04);
    hr.rotation.z = 0.22;
  }
  rb(0.45, Math.max(0.03, rearCushY - 0.06 - floorY), W - 0.3, rearX, (rearCushY - 0.06 + floorY) / 2, 0, 'trim', interior, 0.02);
  if (isSedan) rb(xc - 0.4 - xDeck, 0.02, W - 0.3, (xc - 0.4 + xDeck) / 2, yt(xDeck) - 0.04, 0, 'interior', interior, 0.005);
  rb(xa - 0.5 - (frontSeatX - 0.35), 0.28, 0.24, (xa - 0.5 + frontSeatX - 0.35) / 2, floorY + 0.14, 0, 'trim', interior, 0.04);
  mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.1, 10), 'chrome', interior).position.set(xa - 0.8, floorY + 0.33, 0);

  // ---------- Интерактивные части ----------
  const parts = {
    doorFL: { ...doors.doorFL, t: 0, target: 0 },
    doorFR: { ...doors.doorFR, t: 0, target: 0 },
    doorRL: { ...doors.doorRL, t: 0, target: 0 },
    doorRR: { ...doors.doorRR, t: 0, target: 0 },
    hood: { obj: hood, axis: 'z', angle: 0.85, t: 0, target: 0 },
    trunk: { obj: trunk, axis: 'z', angle: isSedan ? -0.95 : -1.2, t: 0, target: 0 },
    wheels: { t: 0, target: 0, spinT: 0 },
    interior: { t: 0, target: 0 },
  };
  const tagPart = (obj, key) => obj.traverse((o) => (o.userData.part = key));
  for (const k of ['doorFL', 'doorFR', 'doorRL', 'doorRR', 'hood', 'trunk']) tagPart(parts[k].obj, k);
  wheels.forEach((w) => tagPart(w.group, 'wheels'));
  tagPart(interior, 'interior');

  const hotspots = {
    doorFL: new THREE.Vector3((xa + xb) / 2, belt - 0.15, -W / 2 - 0.06),
    doorFR: new THREE.Vector3((xa + xb) / 2, belt - 0.15, W / 2 + 0.06),
    doorRL: new THREE.Vector3((xb + xc) / 2, belt - 0.15, -W / 2 - 0.06),
    doorRR: new THREE.Vector3((xb + xc) / 2, belt - 0.15, W / 2 + 0.06),
    hood: new THREE.Vector3((xa + L / 2) / 2 + 0.1, yt((xa + L / 2) / 2) + 0.1, 0),
    trunk: isSedan ? new THREE.Vector3((xDeck - L / 2) / 2, deck + 0.1, 0) : new THREE.Vector3(-L / 2 - 0.08, (belt + roofY) / 2, 0),
    wheels: new THREE.Vector3(xf, R, -W / 2 - 0.08),
    interior: new THREE.Vector3((xb + xa) / 2 - 0.3, H + 0.12, 0),
  };
  const focus = {
    doorFL: new THREE.Vector3(0.5, 0.45, -1), doorFR: new THREE.Vector3(0.5, 0.45, 1),
    doorRL: new THREE.Vector3(-0.3, 0.45, -1), doorRR: new THREE.Vector3(-0.3, 0.45, 1),
    hood: new THREE.Vector3(1, 1, 0.35), trunk: new THREE.Vector3(-1, 0.8, 0.35),
    wheels: new THREE.Vector3(0.35, 0.15, -1), interior: new THREE.Vector3(0.2, 1.2, -0.6),
  };
  const headPos = new THREE.Vector3(frontSeatX - 0.14, frontCushY + 0.7, driverZ);

  let style = 'real';
  function setStyle(name) {
    style = name;
    const set = mats[name];
    root.traverse((o) => {
      if (o.isMesh && o.userData.mat) o.material = set[o.userData.mat] || set.trim;
    });
  }

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  function update(dt) {
    for (const [k, p] of Object.entries(parts)) {
      const step = dt * (k === 'interior' ? 3 : 1.6);
      if (p.t < p.target) p.t = Math.min(p.target, p.t + step);
      else if (p.t > p.target) p.t = Math.max(p.target, p.t - step);
      if (p.obj) p.obj.rotation[p.axis] = p.angle * ease(p.t);
    }
    const wp = parts.wheels;
    const e = ease(wp.t);
    wp.spinT += dt * e * 6;
    for (const w of wheels) {
      w.spin.rotation.z = -wp.spinT;
      w.group.position.z = w.sgn * (W / 2 - tireW / 2 - 0.025 + e * 0.12);
    }
  }
  function toggle(key, force) {
    const p = parts[key];
    if (!p) return false;
    p.target = force !== undefined ? (force ? 1 : 0) : p.target > 0.5 ? 0 : 1;
    return p.target === 1;
  }

  setStyle('real');
  return { root, parts, toggle, update, setStyle, hotspots, focus, headPos, mats, dims: { L, W, H }, getStyle: () => style };
}
