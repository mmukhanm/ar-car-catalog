import * as THREE from 'three';
import { createMaterialSets } from './materials.js';

// Процедурная low-poly модель автомобиля (≈ 3–6 тыс. треугольников).
// Оси: +X — вперёд, +Y — вверх, +Z — правый борт. Единицы — метры, начало координат — центр на земле.
// Модель собирается из параметров кузова (седан / кроссовер / внедорожник) и реальных габаритов,
// поэтому не требует загрузки тяжёлых GLB и не нарушает ничьих лицензий на 3D-ассеты.

const TYPE = {
  sedan: { fo: 0.93, aOff: 0.55, wsRun: 1.02, hoodF: 0.5, cowl: 0.64, belt: 0.665, deck: 0.69, cargo: 0, tailRake: 0 },
  crossover: { fo: 0.9, aOff: 0.55, wsRun: 0.78, hoodF: 0.58, cowl: 0.645, belt: 0.65, deck: 0, cargo: 0.45, tailRake: 0.2 },
  suv: { fo: 0.86, aOff: 0.42, wsRun: 0.6, hoodF: 0.6, cowl: 0.635, belt: 0.63, deck: 0, cargo: 0.44, tailRake: 0.1 },
};

const geoCache = new Map();
function boxGeo(x, y, z) {
  const k = `b${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(x, y, z));
  return geoCache.get(k);
}

export function buildCar(car, opts = {}) {
  const st = car.style;
  const mats = createMaterialSets(st);
  const T = TYPE[car.category];
  const isSedan = car.category === 'sedan';
  const L = car.dims.L / 1000, W = car.dims.W / 1000, H = car.dims.H / 1000, WB = car.dims.WB / 1000, GC = car.dims.GC / 1000;
  const R = st.wheelR, Ra = R * 1.12;

  const xf = L / 2 - T.fo, xr = xf - WB;
  const yb0 = GC + 0.02, ySill = yb0 + 0.1, floorY = yb0 + 0.14;
  const hoodF = H * T.hoodF, cowl = H * T.cowl, belt = H * T.belt, roofY = H - 0.045;
  const xa = xf - T.aOff, xWs = xa - T.wsRun;
  const xc = xr + Ra + 0.03;
  const xb = Math.max(xa - 1.1, xc + 0.82);
  const zSide = W / 2 - 0.035;
  const deck = H * T.deck, xDeck = xr - 0.66, xRoofR = isSedan ? xr + 0.22 : -L / 2 + 0.1 + T.tailRake;
  const cargoY = isSedan ? floorY + 0.2 : H * T.cargo;
  const yLow = isSedan ? floorY + 0.2 : cargoY;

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
  const box = (sx, sy, sz, x, y, z, key, parent) => {
    const m = mesh(boxGeo(sx, sy, sz), key, parent);
    m.position.set(x, y, z);
    return m;
  };
  // Плита между двумя точками в плоскости XY, вытянутая по Z на ширину w
  const slab = (x1, y1, x2, y2, t, w, key, parent, z = 0) => {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    const m = mesh(boxGeo(len, t, w), key, parent);
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
    m.rotation.z = Math.atan2(dy, dx);
    return m;
  };
  // Балка между двумя 3D-точками
  const beam = (a, b, r, key, parent) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const m = mesh(boxGeo(r, len, r), key, parent);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    return m;
  };
  const extrude = (shape, depth, key, parent, z = 0, bevel = 0.025) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -(depth - 2 * bevel) / 2 + z);
    return mesh(g, key, parent);
  };
  const flat = (pts, key, parent, z) => {
    const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ShapeGeometry(s);
    const m = mesh(g, key, parent);
    m.position.z = z;
    return m;
  };
  const quad = (a, b, c, d, key, parent = body) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.computeVertexNormals();
    return mesh(g, key, parent);
  };

  // ---------- Передняя часть (крылья, бампер, моторный отсек) ----------
  {
    const s = new THREE.Shape();
    s.moveTo(xa, yb0);
    s.lineTo(xf - Ra, yb0);
    s.lineTo(xf - Ra, R);
    s.absarc(xf, R, Ra, Math.PI, 0, true);
    s.lineTo(xf + Ra, yb0);
    s.lineTo(L / 2 - 0.16, yb0 + 0.03);
    s.quadraticCurveTo(L / 2, yb0 + 0.05, L / 2, yb0 + 0.24);
    s.lineTo(L / 2, hoodF - 0.1);
    s.quadraticCurveTo(L / 2, hoodF - 0.04, L / 2 - 0.1, hoodF - 0.04);
    s.lineTo(L / 2 - 0.2, hoodF - 0.2);
    s.lineTo(xa + 0.03, cowl - 0.2);
    s.lineTo(xa, cowl - 0.04);
    s.closePath();
    extrude(s, W, 'paint');
  }
  const hoodTopY = (x) => THREE.MathUtils.lerp(cowl - 0.04, hoodF - 0.04, (x - xa) / (L / 2 - 0.1 - xa));
  const bayY = (x) => hoodTopY(x) - 0.16;
  // Подкапотное пространство: ниша с двигателем, крылья по бокам
  {
    for (const sgn of [-1, 1]) {
      const wall = new THREE.Shape([[xa, cowl - 0.2], [L / 2 - 0.2, hoodF - 0.2], [L / 2 - 0.1, hoodF - 0.04], [xa, cowl - 0.04]].map((p) => new THREE.Vector2(...p)));
      extrude(wall, 0.09, 'paint', body, sgn * (W / 2 - 0.045), 0.01);
    }
    const x1 = xa + 0.05, x2 = L / 2 - 0.22;
    slab(x1, bayY(x1) + 0.012, x2, bayY(x2) + 0.012, 0.006, W - 0.2, 'bay');
    const ex = (xa + L / 2) / 2 - 0.05;
    const ey = bayY(ex);
    box(0.55, 0.16, 0.6, ex, ey + 0.06, 0, 'engine');
    box(0.5, 0.025, 0.48, ex, ey + 0.15, 0, isSedan ? 'trim' : 'engine');
    const cap = new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12);
    mesh(cap, 'accentY').position.set(ex + 0.1, ey + 0.17, 0.12);
    mesh(cap, 'accentB').position.set(ex + 0.2, bayY(ex + 0.2) + 0.08, W / 2 - 0.28);
    box(0.25, 0.16, 0.18, ex - 0.12, bayY(ex - 0.12) + 0.08, -(W / 2 - 0.32), 'black');
    const strut = new THREE.CylinderGeometry(0.07, 0.07, 0.1, 14);
    mesh(strut, 'trim').position.set(xf - 0.05, bayY(xf - 0.05) + 0.06, W / 2 - 0.2);
    mesh(strut, 'trim').position.set(xf - 0.05, bayY(xf - 0.05) + 0.06, -(W / 2 - 0.2));
  }

  // ---------- Задняя часть ----------
  {
    const s = new THREE.Shape();
    s.moveTo(xc, yb0);
    s.lineTo(xr + Ra, yb0);
    s.lineTo(xr + Ra, R);
    s.absarc(xr, R, Ra, 0, Math.PI, false);
    s.lineTo(xr - Ra, yb0);
    s.lineTo(-L / 2 + 0.16, yb0 + 0.03);
    s.quadraticCurveTo(-L / 2, yb0 + 0.05, -L / 2, yb0 + 0.24);
    if (isSedan) {
      s.lineTo(-L / 2, deck - 0.1);
      s.quadraticCurveTo(-L / 2, deck - 0.04, -L / 2 + 0.08, deck - 0.04);
      s.lineTo(xDeck, deck - 0.03);
      s.lineTo(xDeck, yLow);
    } else {
      s.lineTo(-L / 2, cargoY);
    }
    s.lineTo(xc, yLow);
    s.closePath();
    extrude(s, W, 'paint');
    // Пол багажника
    const cx1 = isSedan ? xDeck - 0.04 : xr - 0.2, cx2 = -L / 2 + 0.1;
    const cy = isSedan ? deck - 0.025 : cargoY + 0.004;
    slab(cx1, cy, cx2, cy, 0.006, W - 0.24, 'bay');
  }

  // ---------- Боковины за задними дверями (C/D-стойки) ----------
  for (const sgn of [-1, 1]) {
    const z = sgn * zSide;
    if (isSedan) {
      const pts = [[xc, yLow], [xDeck, yLow], [xDeck, deck - 0.03], [xRoofR, roofY], [xc + 0.14, roofY], [xc, belt + 0.1]];
      const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
      extrude(sh, 0.05, 'paint', body, z, 0.01);
    } else {
      const xt = -L / 2 + 0.05;
      const sh = new THREE.Shape([[xc, yLow], [xt, yLow], [xt, belt], [xc, belt]].map((p) => new THREE.Vector2(...p)));
      extrude(sh, 0.05, 'paint', body, z, 0.01);
      flat([[xc, belt], [xt + 0.04, belt], [xRoofR + 0.02, roofY - 0.02], [xc, roofY - 0.02]], 'glass', body, z + sgn * 0.02);
      beam([xt + 0.04, belt, z], [xRoofR + 0.02, roofY, z], 0.07, car.id === 'rangerover' ? 'black' : 'paint');
      beam([xc, belt, z], [xc, roofY, z], 0.06, 'black');
    }
    // Порог
    box(xa - xc, ySill - yb0, 0.1, (xa + xc) / 2, (ySill + yb0) / 2, sgn * (W / 2 - 0.06), 'trim');
    // Стойки A и B
    beam([xa, cowl - 0.02, sgn * (W / 2 - 0.07)], [xWs, roofY, sgn * (W / 2 - 0.07)], 0.07, 'black');
    box(0.08, roofY - belt, 0.06, xb, (roofY + belt) / 2, sgn * (W / 2 - 0.08), 'black');
    // Арки колёс (пластиковые накладки)
    const archTrim = new THREE.RingGeometry(Ra - 0.01, Ra + (isSedan ? 0.02 : 0.06), 18, 1, 0, Math.PI);
    for (const x of [xf, xr]) {
      const a = mesh(archTrim, isSedan ? 'paint' : 'black');
      a.position.set(x, R, sgn * (W / 2 + 0.002));
      if (sgn < 0) a.rotation.y = Math.PI;
    }
  }
  // Подкрылки
  const liner = new THREE.CylinderGeometry(Ra - 0.005, Ra - 0.005, W - 0.06, 14, 1, true, Math.PI / 2, Math.PI);
  liner.rotateX(Math.PI / 2);
  for (const x of [xf, xr]) mesh(liner, 'black').position.set(x, R, 0);

  // ---------- Крыша, стёкла ----------
  {
    const sh = new THREE.Shape();
    sh.moveTo(xWs, roofY - 0.03);
    sh.quadraticCurveTo((xWs + xRoofR) / 2, H + 0.02, xRoofR, roofY - 0.02);
    sh.lineTo(xRoofR, roofY - 0.06);
    sh.lineTo(xWs, roofY - 0.07);
    sh.closePath();
    extrude(sh, W - 0.1, car.id === 'rangerover' || car.id === 'rox01' ? 'black' : 'paint', body, 0, 0.02);
  }
  quad([xa, cowl - 0.02, -(W / 2 - 0.08)], [xa, cowl - 0.02, W / 2 - 0.08], [xWs, roofY - 0.03, W / 2 - 0.08], [xWs, roofY - 0.03, -(W / 2 - 0.08)], 'glass');
  if (isSedan) {
    quad([xRoofR, roofY - 0.03, -(W / 2 - 0.12)], [xRoofR, roofY - 0.03, W / 2 - 0.12], [xDeck, deck - 0.02, W / 2 - 0.12], [xDeck, deck - 0.02, -(W / 2 - 0.12)], 'glass');
  }
  // Пол салона
  box(xa - xc + 0.05, floorY - yb0, W - 0.16, (xa + xc) / 2, (floorY + yb0) / 2, 0, 'interior');

  // ---------- Решётка, оптика, бамперы ----------
  const xF = L / 2 + 0.012;
  const faceLo = yb0 + 0.24, faceHi = hoodF - 0.1, faceH = faceHi - faceLo;
  const grille = st.grille;
  if (grille === 'closed') {
    box(0.02, 0.05, W * 0.55, xF, faceHi - 0.02, 0, 'black');
  } else if (grille === 'spindle') {
    const sh = new THREE.Shape([[-0.42, 0.5], [0.42, 0.5], [0.3, 0.05], [0.5, -0.5], [-0.5, -0.5], [-0.3, 0.05]].map((p) => new THREE.Vector2(p[0] * W * 0.7, p[1] * (faceH + 0.15))));
    const g = extrude(sh, 0.03, 'black', body, 0, 0);
    g.rotation.y = Math.PI / 2;
    g.position.set(xF, faceLo + faceH / 2 - 0.05, 0);
    for (let i = 0; i < 6; i++) box(0.01, 0.012, W * 0.55, xF + 0.02, faceLo - 0.1 + i * (faceH + 0.1) / 6, 0, 'chrome');
  } else {
    const gw = { wide: 0.72, tiger: 0.5, hammer: 0.35, parametric: 0.72, boxy: 0.62, mesh: 0.6 }[grille] ?? 0.6;
    const gh = { wide: 0.55, tiger: 0.4, hammer: 0.25, parametric: 0.85, boxy: 0.85, mesh: 0.55 }[grille] ?? 0.5;
    const gy = grille === 'tiger' || grille === 'hammer' ? faceHi - faceH * gh / 2 - 0.02 : faceLo + faceH * 0.5;
    box(0.03, faceH * gh, W * gw, xF, gy, 0, 'black');
    if (grille === 'boxy' || grille === 'mesh' || grille === 'parametric') {
      const n = grille === 'boxy' ? 3 : 5;
      for (let i = 0; i < n; i++) box(0.01, 0.012, W * gw - 0.04, xF + 0.017, gy - faceH * gh / 2 + (i + 1) * faceH * gh / (n + 1), 0, grille === 'mesh' ? 'trim' : 'chrome');
    }
    if (grille === 'tiger') {
      box(0.03, 0.02, W * 0.52, xF + 0.004, faceHi - 0.01, 0, 'chrome');
    }
  }
  // Нижний воздухозаборник и бамперы
  box(0.08, 0.09, W * 0.6, L / 2 - 0.03, yb0 + 0.14, 0, 'black');
  box(0.08, 0.08, W - 0.2, -L / 2 + 0.03, yb0 + 0.12, 0, isSedan ? 'black' : 'trim');
  if (!isSedan) box(0.06, 0.03, W * 0.5, L / 2 - 0.05, yb0 + 0.06, 0, 'chrome');

  // Фары
  const lights = st.lights;
  const hy = hoodF - 0.08;
  for (const sgn of [-1, 1]) {
    const zc = sgn * (W / 2 - 0.25);
    if (lights === 'square') box(0.03, 0.12, 0.28, xF - 0.005, hy - 0.05, zc, 'headlight');
    else if (lights === 'slim') box(0.03, 0.035, 0.4, xF, hy, sgn * (W / 2 - 0.28), 'headlight');
    else if (lights === 'boomerang') {
      box(0.03, 0.04, 0.3, xF, hy, zc, 'headlight');
      box(0.03, 0.18, 0.04, xF, hy - 0.1, sgn * (W / 2 - 0.12), 'headlight');
    } else box(0.03, 0.05, 0.34, xF, hy - 0.02, zc, 'headlight');
  }
  if (lights === 'bar') box(0.02, 0.022, W - 0.2, xF + 0.004, hy + 0.025, 0, 'headlight');

  // ---------- Колёса ----------
  const wheels = [];
  const tireW = THREE.MathUtils.clamp(R * 0.68, 0.22, 0.29);
  const tireG = new THREE.CylinderGeometry(R, R, tireW, 28);
  tireG.rotateX(Math.PI / 2);
  const barrelG = new THREE.CylinderGeometry(R * 0.66, R * 0.66, tireW + 0.006, 24);
  barrelG.rotateX(Math.PI / 2);
  const lipG = new THREE.TorusGeometry(R * 0.65, 0.016, 6, 28);
  const hubG = new THREE.CylinderGeometry(R * 0.12, R * 0.12, 0.03, 12);
  hubG.rotateX(Math.PI / 2);
  const discG = new THREE.CylinderGeometry(R * 0.5, R * 0.5, 0.03, 20);
  discG.rotateX(Math.PI / 2);
  const n = st.spokes;
  for (const [x, sgn, id] of [[xf, -1, 'FL'], [xf, 1, 'FR'], [xr, -1, 'RL'], [xr, 1, 'RR']]) {
    const g = new THREE.Group();
    g.position.set(x, R, sgn * (W / 2 - tireW / 2 - 0.02));
    body.add(g);
    const spin = new THREE.Group();
    g.add(spin);
    mesh(tireG, 'tire', spin);
    mesh(barrelG, 'brake', spin);
    mesh(discG, 'brake', spin).position.z = sgn * 0.02;
    const zo = sgn * (tireW / 2 + 0.008);
    mesh(lipG, 'rim', spin).position.z = zo;
    mesh(hubG, 'chrome', spin).position.z = zo + sgn * 0.01;
    const spokeG = boxGeo(R * 0.56, n > 6 ? 0.032 : 0.05, 0.022);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const s = mesh(spokeG, 'rim', spin);
      s.position.set(Math.cos(a) * R * 0.36, Math.sin(a) * R * 0.36, zo);
      s.rotation.z = a;
    }
    wheels.push({ group: g, spin, id, sgn });
  }

  // ---------- Двери ----------
  const doors = {};
  const aAtBelt = xa - ((belt - cowl) / (roofY - cowl)) * T.wsRun;
  const makeDoor = (key, xFront, xRear, sgn, front) => {
    const pivot = new THREE.Group();
    pivot.position.set(xFront, 0, sgn * zSide);
    body.add(pivot);
    const len = xFront - xRear;
    box(len - 0.01, belt - ySill, 0.05, -len / 2, (belt + ySill) / 2, 0, 'paint', pivot);
    // Обшивка изнутри
    box(len - 0.06, belt - ySill - 0.06, 0.01, -len / 2, (belt + ySill) / 2, -sgn * 0.032, 'interior', pivot);
    // Подлокотник
    box(len * 0.55, 0.05, 0.08, -len / 2, belt - 0.2, -sgn * 0.07, 'interior', pivot);
    // Ручка
    box(0.15, 0.03, 0.02, -len + 0.22, belt - 0.1, sgn * 0.033, 'chrome', pivot);
    // Окно
    const win = front
      ? [[-len, belt], [aAtBelt - xFront, belt], [xWs - xFront + 0.02, roofY - 0.05], [-len, roofY - 0.05]]
      : isSedan
        ? [[-len, belt], [0, belt], [0, roofY - 0.05], [-len + 0.14, roofY - 0.05], [-len, belt + 0.1]]
        : [[-len, belt], [0, belt], [0, roofY - 0.05], [-len, roofY - 0.05]];
    flat(win, 'glass', pivot, 0);
    // Рамка окна
    const top = win.filter((p) => p[1] > belt + 0.05);
    for (let i = 0; i < top.length - 1; i++) beam([top[i][0], top[i][1], 0], [top[i + 1][0], top[i + 1][1], 0], 0.03, 'black', pivot);
    box(len - 0.01, 0.02, 0.06, -len / 2, belt + 0.01, 0, 'chrome', pivot);
    if (front) {
      // Зеркало
      const mx = aAtBelt - xFront - 0.08;
      box(0.06, 0.06, 0.1, mx, belt + 0.02, sgn * 0.06, 'black', pivot);
      box(0.12, 0.12, 0.2, mx - 0.02, belt + 0.07, sgn * 0.17, isSedan ? 'paint' : 'black', pivot);
    }
    doors[key] = { obj: pivot, axis: 'y', angle: sgn < 0 ? -1.1 : 1.1 };
  };
  makeDoor('doorFL', xa, xb + 0.01, -1, true);
  makeDoor('doorFR', xa, xb + 0.01, 1, true);
  makeDoor('doorRL', xb - 0.01, xc + 0.005, -1, false);
  makeDoor('doorRR', xb - 0.01, xc + 0.005, 1, false);

  // ---------- Капот ----------
  const hood = new THREE.Group();
  hood.position.set(xa + 0.02, cowl - 0.02, 0);
  body.add(hood);
  {
    const x2 = L / 2 - 0.05 - hood.position.x, y2 = hoodF - 0.02 - hood.position.y;
    slab(0, 0, x2, y2, 0.035, W - 0.08, 'paint', hood);
  }

  // ---------- Крышка багажника / дверь багажа ----------
  const trunk = new THREE.Group();
  body.add(trunk);
  const tail = st.tail;
  if (isSedan) {
    trunk.position.set(xDeck, deck, 0);
    const x2 = -L / 2 + 0.04 - xDeck;
    slab(0, 0, x2, -0.04, 0.035, W - 0.1, 'paint', trunk);
    slab(x2, -0.04, x2 - 0.02, -0.12, 0.03, W - 0.1, 'paint', trunk);
    // Фонари на корпусе
    const ty = deck - 0.16;
    if (tail !== 'split') box(0.02, tail === 'slim' ? 0.025 : 0.04, W - 0.16, -L / 2 - 0.01, ty, 0, 'taillight');
    for (const sgn of [-1, 1]) box(0.03, 0.07, 0.32, -L / 2 - 0.005, ty, sgn * (W / 2 - 0.2), 'taillight');
  } else {
    trunk.position.set(xRoofR, roofY - 0.02, 0);
    const x1 = -L / 2 + 0.06 + T.tailRake * 0.4 - xRoofR, y1 = belt - trunk.position.y;
    const x2 = -L / 2 + 0.01 - xRoofR, y2 = cargoY - trunk.position.y;
    slab(0, 0, x1, y1, 0.02, W - 0.16, 'glass', trunk);
    const panel = slab(x1, y1, x2, y2, 0.05, W - 0.1, 'paint', trunk);
    // Спойлер
    slab(0.02, 0.0, -0.12, -0.02, 0.03, W - 0.18, isSedan ? 'paint' : 'black', trunk);
    // Фонари на двери багажа
    const tlen = Math.hypot(x2 - x1, y2 - y1);
    if (tail !== 'split') box(tail === 'slim' ? 0.025 : 0.04, 0.02, W - 0.16, -tlen / 2 + 0.06, -0.03, 0, 'taillight', panel).rotation.z = Math.PI / 2;
    for (const sgn of [-1, 1]) box(0.14, 0.03, 0.26, -tlen / 2 + 0.11, -0.03, sgn * (W / 2 - 0.2), 'taillight', panel);
  }

  // ---------- Салон ----------
  const interior = new THREE.Group();
  body.add(interior);
  const dashX = xa - 0.25;
  box(0.5, cowl - floorY - 0.2, W - 0.14, dashX, (cowl + floorY + 0.2) / 2 - 0.02, 0, 'dash', interior);
  slab(xa - 0.02, cowl - 0.03, xa - 0.55, cowl - 0.08, 0.05, W - 0.14, 'dash', interior);
  const driverZ = -(W / 2) * 0.43;
  // Экраны: приборная панель + мультимедиа
  const scr = box(0.015, 0.13, 0.78, xa - 0.53, cowl - 0.02, driverZ + 0.3, 'screen', interior);
  scr.rotation.z = -0.15;
  box(0.02, 0.1, W * 0.5, xa - 0.5, cowl - 0.22, 0.1, 'trim', interior);
  // Руль
  {
    const sw = new THREE.Group();
    sw.position.set(xa - 0.68, cowl - 0.12, driverZ);
    sw.rotation.z = 0.35;
    interior.add(sw);
    const rim = mesh(new THREE.TorusGeometry(0.18, 0.022, 8, 28), 'dash', sw);
    rim.rotation.y = Math.PI / 2;
    for (const a of [0, Math.PI * 0.8, Math.PI * 1.2]) {
      const sp = box(0.02, 0.17, 0.04, 0, 0, 0, 'trim', sw);
      sp.rotation.x = a;
      sp.translateY(-0.085);
    }
    box(0.06, 0.09, 0.09, 0, 0, 0, 'trim', sw);
    beam([0.0, 0, 0], [0.3, -0.1, 0], 0.05, 'trim', sw);
  }
  // Сиденья
  const seat = (x, cy, z, w) => {
    box(0.5, 0.12, w, x, cy, z, 'seat', interior);
    const back = box(0.12, 0.62, w * 0.95, x - 0.27, cy + 0.33, z, 'seat', interior);
    back.rotation.z = 0.2;
    const head = box(0.08, 0.17, Math.min(w * 0.5, 0.26), x - 0.34, cy + 0.72, z, 'seat', interior);
    head.rotation.z = 0.2;
  };
  const frontSeatX = xb + 0.25, frontCushY = floorY + 0.26;
  seat(frontSeatX, frontCushY, driverZ, 0.52);
  seat(frontSeatX, frontCushY, -driverZ, 0.52);
  box(0.4, 0.2, 0.52, frontSeatX + 0.1, floorY + 0.1, driverZ, 'trim', interior);
  box(0.4, 0.2, 0.52, frontSeatX + 0.1, floorY + 0.1, -driverZ, 'trim', interior);
  const rearCushY = isSedan ? yLow + 0.08 : Math.max(cargoY + 0.08, floorY + 0.3);
  const rearX = xc + (isSedan ? 0.08 : 0.02);
  box(0.5, 0.12, W - 0.3, rearX, rearCushY, 0, 'seat', interior);
  const rb = box(0.12, 0.6, W - 0.3, rearX - 0.27, rearCushY + 0.33, 0, 'seat', interior);
  rb.rotation.z = 0.22;
  for (const z of [-0.45, 0, 0.45].map((k) => k * (W - 0.3) / 1.4)) {
    const hr = box(0.08, 0.15, 0.24, rearX - 0.35, rearCushY + (isSedan ? 0.6 : 0.7), z, 'seat', interior);
    hr.rotation.z = 0.22;
  }
  if (!isSedan) box(0.5, Math.max(0.02, rearCushY - 0.06 - floorY), W - 0.3, rearX, (rearCushY - 0.06 + floorY) / 2, 0, 'trim', interior);
  // Центральный тоннель
  box(xa - 0.5 - (frontSeatX - 0.35), 0.3, 0.24, (xa - 0.5 + frontSeatX - 0.35) / 2, floorY + 0.15, 0, 'trim', interior);
  mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.1, 10), 'chrome', interior).position.set(xa - 0.75, floorY + 0.35, 0);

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
  // Привязка мешей к частям — для выбора касанием
  const tagPart = (obj, key) => obj.traverse((o) => (o.userData.part = key));
  for (const k of ['doorFL', 'doorFR', 'doorRL', 'doorRR', 'hood', 'trunk']) tagPart(parts[k].obj, k);
  wheels.forEach((w) => tagPart(w.group, 'wheels'));
  tagPart(interior, 'interior');

  const hotspots = {
    doorFL: new THREE.Vector3((xa + xb) / 2, belt - 0.15, -W / 2 - 0.06),
    doorFR: new THREE.Vector3((xa + xb) / 2, belt - 0.15, W / 2 + 0.06),
    doorRL: new THREE.Vector3((xb + xc) / 2, belt - 0.15, -W / 2 - 0.06),
    doorRR: new THREE.Vector3((xb + xc) / 2, belt - 0.15, W / 2 + 0.06),
    hood: new THREE.Vector3((xa + L / 2) / 2 + 0.1, hoodTopY((xa + L / 2) / 2) + 0.1, 0),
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
  const headPos = new THREE.Vector3(frontSeatX - 0.12, frontCushY + 0.7, driverZ);

  let style = 'real';
  function setStyle(name) {
    style = name;
    const set = mats[name];
    root.traverse((o) => {
      if (o.isMesh && o.userData.mat) o.material = set[o.userData.mat];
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
      w.group.position.z = w.sgn * (W / 2 - tireW / 2 - 0.02 + e * 0.12);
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
