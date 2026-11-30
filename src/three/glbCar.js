import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { holoUniforms } from './materials.js';

// Загрузка реальной 3D-модели машины (GLB) и приведение её к общему интерфейсу,
// который использует сцена: root, parts, toggle, update, setStyle, hotspots, focus, headPos, dims.
// Оси, как у процедурных моделей: +X — вперёд, +Y — вверх, +Z — правый борт, метры, центр на земле.

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

// Голограммные материалы (общий шейдер из materials.js переиспользуем через onBeforeCompile не нужно — простой вариант)
const holoVS = `varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`;
const holoFS = `uniform vec3 uColor; uniform float uTime; uniform float uBase; uniform float uScale; varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){ vec3 n = normalize(vN); vec3 v = normalize(vV); float f = pow(1.0 - abs(dot(n, v)), 2.2);
float h = vW.y / uScale; float scan = smoothstep(0.55, 1.0, sin(h * 90.0 - uTime * 6.0) * 0.5 + 0.5) * 0.35;
float fl = 0.93 + 0.07 * sin(uTime * 37.0); float a = (uBase + f * 0.85 + scan * 0.5) * fl;
gl_FragColor = vec4(uColor * (0.3 + f * 1.2 + scan), clamp(a * 0.7, 0.0, 1.0)); }`;
const holoMat = (color, base) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uTime: holoUniforms.uTime, uScale: holoUniforms.uScale },
  vertexShader: holoVS, fragmentShader: holoFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});

const RX = {
  glass: /glass|window|windshield|windscreen|стекл/i,
  light: /light|lamp|led|headl|taill|фар|фонар/i,
  interior: /interior|seat|dash|steer|carpet|leather|cabin|inside|salon|салон|сиден/i,
  wheel: /wheel|tire|tyre|rim|disc|brake|caliper|колес|шин|диск/i,
};

// Стандартные материалы для «глиняных» моделей (без текстур): cfg.mats = { имяМатериала: 'paint' | 'glass' | ... }
const STD = {
  glass: () => new THREE.MeshPhysicalMaterial({ color: '#0b1016', metalness: 0.1, roughness: 0.03, transparent: true, opacity: 0.72, depthWrite: false, envMapIntensity: 1.4, side: THREE.DoubleSide }),
  tire: () => new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9, metalness: 0 }),
  rim: () => new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: 0.28, metalness: 0.9 }),
  darkrim: () => new THREE.MeshStandardMaterial({ color: '#2a2d31', roughness: 0.35, metalness: 0.8 }),
  chrome: () => new THREE.MeshStandardMaterial({ color: '#e8ecef', roughness: 0.08, metalness: 1 }),
  black: () => new THREE.MeshStandardMaterial({ color: '#0d0e10', roughness: 0.55, metalness: 0.1 }),
  gloss: () => new THREE.MeshPhysicalMaterial({ color: '#08090a', roughness: 0.15, metalness: 0.2, clearcoat: 1 }),
  plastic: () => new THREE.MeshStandardMaterial({ color: '#26282b', roughness: 0.7, metalness: 0 }),
  interior: () => new THREE.MeshStandardMaterial({ color: '#2b2622', roughness: 0.8, metalness: 0 }),
  light: () => new THREE.MeshPhysicalMaterial({ color: '#f4f8ff', emissive: '#c9dcff', emissiveIntensity: 0.35, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.9 }),
  redlight: () => new THREE.MeshPhysicalMaterial({ color: '#8a0710', emissive: '#c4101c', emissiveIntensity: 0.5, roughness: 0.1, transparent: true, opacity: 0.92 }),
  amber: () => new THREE.MeshStandardMaterial({ color: '#d9861c', emissive: '#7a4000', roughness: 0.2 }),
  caliper: () => new THREE.MeshStandardMaterial({ color: '#7d7f83', roughness: 0.5, metalness: 0.6 }),
  plate: () => new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.6 }),
};
const KIND_OF_STD = { glass: 'glass', tire: 'wheel', rim: 'wheel', darkrim: 'wheel', caliper: 'wheel', light: 'light', redlight: 'light', amber: 'light', interior: 'interior' };

function makePaint(color, base) {
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1 });
  if (base) {
    for (const k of ['normalMap', 'aoMap', 'side']) if (base[k] != null) m[k] = base[k];
  }
  return m;
}

const pip = (x, y, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/**
 * cfg (public/models/index.json):
 *  file, rotY/rotX (градусы; перёд машины → +X), drop: [имена узлов, которые убрать],
 *  paint: [имена материалов краски], mats: { материал: тип из STD | 'paint' },
 *  cut: {          // вырезание деталей из цельного кузова (координаты в метрах, вид сбоку: x — вперёд, y — вверх)
 *    doorF: [[x,y],...], doorR: [[x,y],...], zIn,   // контуры передней/задней двери, zIn — глубина от борта
 *    hood: [[x,y],...], hoodZ, trunk: [[x,y],...], trunkZ,
 *    wheels: [xFront, xRear, r, zIn]
 *  }
 *  parts: { doorFL: [имена узлов], ... } — если детали уже отдельные узлы в модели.
 */
export async function loadGlbCar(car, cfg, onProgress) {
  const gltf = await new Promise((res, rej) => loader.load(cfg.file + (cfg.v ? `?v=${cfg.v}` : ''), res, (e) => e.total && onProgress?.(e.loaded / e.total), rej));
  const src = gltf.scene;
  // лишние объекты (подставки, фон, дубли)
  if (cfg.drop?.length) {
    const kill = [];
    src.traverse((o) => { if (cfg.drop.includes(o.name)) kill.push(o); });
    kill.forEach((o) => o.removeFromParent());
  }
  const root = new THREE.Group();
  root.name = car.id;
  const holder = new THREE.Group();
  holder.add(src);
  root.add(holder);
  root.updateMatrixWorld(true);
  {
    holder.rotation.x = THREE.MathUtils.degToRad(cfg.rotX || 0);
    root.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(holder).getSize(new THREE.Vector3());
    holder.rotation.y = (b0.z > b0.x ? Math.PI / 2 : 0) + THREE.MathUtils.degToRad(cfg.rotY || 0);
    root.updateMatrixWorld(true);
  }

  // Масштаб под реальную длину, центр на земле
  let box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  const L = car.dims.L / 1000;
  const s = L / Math.max(size.x, 1e-6);
  holder.scale.setScalar(s);
  root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(holder);
  const c = box.getCenter(new THREE.Vector3());
  holder.position.x -= c.x;
  holder.position.z -= c.z;
  holder.position.y -= box.min.y;
  root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(holder);
  const dimsM = box.getSize(new THREE.Vector3());
  const W = dimsM.z, H = dimsM.y;
  const Wb = car.dims.W / 1000; // ширина кузова без зеркал

  // Материалы
  const paintColor = new THREE.Color(car.style.color);
  const matCache = new Map();
  const remap = (m) => {
    if (!m) return { m, kind: null };
    const t = cfg.mats?.[m.name] || (cfg.paint?.includes(m.name) ? 'paint' : cfg.mats?.['*'] || null);
    if (!t) return { m, kind: null };
    const key = t + '|' + m.uuid;
    if (!matCache.has(key)) matCache.set(key, t === 'paint' ? makePaint(paintColor, m) : t === 'keep' ? m : STD[t]?.() || m);
    return { m: matCache.get(key), kind: t === 'paint' ? 'body' : KIND_OF_STD[t] || (t === 'keep' ? null : 'body') };
  };
  const holo = { body: holoMat('#38e1ff', 0.03), glass: holoMat('#7fd8ff', 0), light: holoMat('#bff4ff', 0.15), interior: holoMat('#2fb8ff', 0.08), wheel: holoMat('#1fa6d6', 0.1) };
  const meshes = [];
  const register = (o, kind, orig) => {
    const xray = (Array.isArray(orig) ? orig : [orig]).map((m) => {
      if (kind === 'interior' || kind === 'wheel') return m;
      const x = m.clone();
      x.transparent = true;
      x.opacity = kind === 'glass' ? 0.05 : 0.15;
      x.depthWrite = false;
      return x;
    });
    const e = { o, kind, orig, xray: Array.isArray(orig) ? xray : xray[0] };
    meshes.push(e);
    return e;
  };
  src.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = true;
    if (!o.geometry.attributes.normal || cfg.renormal?.includes?.(o.material?.name)) {
      // модель без нормалей (сшитая при оптимизации) — сглаживаем, сохраняя острые рёбра
      o.geometry = toCreasedNormals(o.geometry, THREE.MathUtils.degToRad(48));
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) { m.flatShading = false; m.needsUpdate = true; }
    }
    let kind = null;
    if (!Array.isArray(o.material)) {
      const r = remap(o.material);
      o.material = r.m;
      kind = r.kind;
    }
    if (!kind) {
      const names = `${o.name} ${o.parent?.name || ''} ${(Array.isArray(o.material) ? o.material : [o.material]).map((m) => m?.name).join(' ')}`;
      kind = RX.glass.test(names) || (o.material?.transparent && o.material.opacity < 0.9) ? 'glass' : RX.light.test(names) ? 'light' : RX.interior.test(names) ? 'interior' : RX.wheel.test(names) ? 'wheel' : 'body';
    }
    if (o.material && !Array.isArray(o.material) && o.material.map) o.material.map.anisotropy = 4;
    register(o, kind, o.material);
  });

  // ── Вырезание деталей из цельной геометрии ─────────────────────────────
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const tmpM = new THREE.Matrix4(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  const dsCache = new Map();
  function cut(test, filter) {
    const out = [];
    for (const e of meshes.slice()) {
      const o = e.o;
      if (filter && !filter(e)) continue;
      const g = o.geometry;
      if (!g?.attributes.position || g.groups.length > 1) continue;
      o.updateMatrixWorld(true);
      tmpM.multiplyMatrices(rootInv, o.matrixWorld);
      const pos = g.attributes.position;
      const idx = g.index ? g.index.array : null;
      const n = idx ? idx.length : pos.count;
      const keep = [], take = [];
      for (let i = 0; i < n; i += 3) {
        const a = idx ? idx[i] : i, b = idx ? idx[i + 1] : i + 1, cc = idx ? idx[i + 2] : i + 2;
        va.fromBufferAttribute(pos, a).applyMatrix4(tmpM);
        vb.fromBufferAttribute(pos, b).applyMatrix4(tmpM);
        vc.fromBufferAttribute(pos, cc).applyMatrix4(tmpM);
        va.add(vb).add(vc).multiplyScalar(1 / 3);
        (test(va.x, va.y, va.z) ? take : keep).push(a, b, cc);
      }
      if (!take.length) continue;
      const mk = (arr) => {
        const ng = new THREE.BufferGeometry();
        for (const [k, v] of Object.entries(g.attributes)) ng.setAttribute(k, v);
        ng.setIndex(arr);
        return ng;
      };
      const pg = mk(take);
      // габариты только по вырезанным треугольникам (атрибуты общие с исходным мешем)
      const bb = new THREE.Box3();
      for (const vi of take) bb.expandByPoint(va.fromBufferAttribute(pos, vi));
      pg.boundingBox = bb;
      pg.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      let pm = o.material;
      if (pm && !Array.isArray(pm) && pm.side !== THREE.DoubleSide) {
        // у отделённой детали видна и внутренняя сторона
        if (!dsCache.has(pm)) { const d = pm.clone(); d.side = THREE.DoubleSide; dsCache.set(pm, d); }
        pm = dsCache.get(pm);
      }
      const piece = new THREE.Mesh(pg, pm);
      piece.name = o.name + '_cut';
      piece.frustumCulled = false;
      o.parent.add(piece);
      piece.position.copy(o.position); piece.quaternion.copy(o.quaternion); piece.scale.copy(o.scale);
      piece.updateMatrixWorld(true);
      if (keep.length) { const kg = mk(keep); kg.boundingBox = g.boundingBox; kg.boundingSphere = g.boundingSphere; o.geometry = kg; } else o.visible = false;
      const pe = register(piece, e.kind, pm);
      pe.xray = e.xray;
      out.push(piece);
    }
    return out;
  }

  // Интерактивные части
  const parts = {};
  const findNodes = (key) => {
    const spec = cfg.parts?.[key];
    if (!spec) return [];
    const rx = new RegExp(spec, 'i');
    const out = [];
    src.traverse((o) => { if (rx.test(o.name)) out.push(o); });
    return out.filter((nn) => !out.some((m) => m !== nn && isAncestor(m, nn)));
  };
  const mkPivot = (key, nodes, hinge, axis, angle) => {
    if (!nodes.length) return null;
    root.updateMatrixWorld(true);
    const b = new THREE.Box3();
    nodes.forEach((nn) => b.expandByObject(nn));
    b.applyMatrix4(rootInv);
    const p = new THREE.Vector3(
      hinge.x === 'max' ? b.max.x : hinge.x === 'min' ? b.min.x : typeof hinge.x === 'number' ? hinge.x : (b.min.x + b.max.x) / 2,
      hinge.y === 'max' ? b.max.y : typeof hinge.y === 'number' ? hinge.y : (b.min.y + b.max.y) / 2,
      hinge.z === 'out' ? (b.min.z + b.max.z > 0 ? b.max.z : b.min.z) : (b.min.z + b.max.z) / 2,
    );
    const pivot = new THREE.Group();
    pivot.position.copy(p);
    root.add(pivot);
    pivot.updateMatrixWorld(true);
    nodes.forEach((nn) => pivot.attach(nn));
    pivot.traverse((o) => (o.userData.part = key));
    return { obj: pivot, axis, angle, t: 0, target: 0, available: true, box: b };
  };
  const C = cfg.cut || {};
  const noWheel = (e) => e.kind !== 'wheel';
  const zIn = C.zIn ?? 0.24;
  const doorDefs = [['doorFL', 'doorF', -1], ['doorFR', 'doorF', 1], ['doorRL', 'doorR', -1], ['doorRR', 'doorR', 1]];
  for (const [k, polyKey, side] of doorDefs) {
    let nodes = findNodes(k);
    const poly = C[polyKey];
    if (!nodes.length && poly) nodes = cut((x, y, z) => z * side > Wb / 2 - zIn && pip(x, y, poly), noWheel);
    const hx = poly ? Math.max(...poly.map((q) => q[0])) : 'max';
    parts[k] = mkPivot(k, nodes, { x: poly ? hx - 0.03 : 'max', z: 'out' }, 'y', side < 0 ? -1.05 : 1.05);
  }
  {
    let nodes = findNodes('hood');
    if (!nodes.length && C.hood) nodes = cut((x, y, z) => Math.abs(z) < (C.hoodZ ?? Wb / 2 - 0.08) && pip(x, y, C.hood), noWheel);
    const hx = C.hood ? Math.min(...C.hood.map((q) => q[0])) : 'min';
    parts.hood = mkPivot('hood', nodes, { x: hx, y: 'max' }, 'z', 0.9);
  }
  {
    let nodes = findNodes('trunk');
    if (!nodes.length && C.trunk) nodes = cut((x, y, z) => Math.abs(z) < (C.trunkZ ?? Wb / 2 - 0.1) && pip(x, y, C.trunk), noWheel);
    const hx = C.trunk ? Math.max(...C.trunk.map((q) => q[0])) : 'max';
    parts.trunk = mkPivot('trunk', nodes, { x: hx, y: 'max' }, 'z', car.category === 'sedan' ? -1.0 : -1.25);
  }
  for (const k of Object.keys(parts)) if (!parts[k]) parts[k] = { t: 0, target: 0, available: false };

  // Колёса: отдельные узлы (cfg.wheels) или вырезанные цилиндры
  const wheels = [];
  if (cfg.wheels) {
    const rx = new RegExp(cfg.wheels, 'i');
    const found = [];
    src.traverse((o) => { if (rx.test(o.name)) found.push(o); });
    const leaves = new Set();
    found.forEach((f) => f.traverse((o) => o.isMesh && leaves.add(o)));
    // группируем меши по колёсам (по центру)
    const groups = [];
    for (const o of leaves) {
      const b = new THREE.Box3().setFromObject(o).applyMatrix4(rootInv);
      if (b.isEmpty()) continue;
      const cc = b.getCenter(new THREE.Vector3());
      let g = groups.find((q) => Math.abs(q.c.x - cc.x) < 0.45 && Math.sign(q.c.z) === Math.sign(cc.z));
      if (!g) groups.push((g = { c: cc, nodes: [], box: new THREE.Box3() }));
      g.nodes.push(o); g.box.union(b);
    }
    for (const g of groups) {
      const piv = new THREE.Group();
      const cc = g.box.getCenter(new THREE.Vector3());
      piv.position.set(cc.x, cc.y, cc.z);
      root.add(piv);
      piv.updateMatrixWorld(true);
      g.nodes.forEach((o) => piv.attach(o));
      wheels.push(piv);
    }
  } else if (C.wheels) {
    const [xf, xr, r0, yc = r0, wz = 0.22] = C.wheels;
    const r = r0 * 0.96;
    for (const x0 of [xf, xr]) for (const side of [-1, 1]) {
      const ps = cut((x, y, z) => z * side > Wb / 2 - wz && (x - x0) ** 2 + (y - yc) ** 2 < r * r, (e) => e.kind !== 'interior');
      if (!ps.length) continue;
      const piv = new THREE.Group();
      piv.position.set(x0, yc, 0);
      root.add(piv);
      piv.updateMatrixWorld(true);
      ps.forEach((q) => piv.attach(q));
      wheels.push(piv);
    }
  }
  wheels.forEach((w) => w.traverse((o) => (o.userData.part = 'wheels')));
  parts.wheels = { t: 0, target: 0, spinT: 0, available: wheels.length > 0 };
  parts.interior = { t: 0, target: 0, available: !cfg.noInterior };

  // Точки и ракурсы
  const ctr = (poly, d) => (poly ? [poly.reduce((a, q) => a + q[0], 0) / poly.length, poly.reduce((a, q) => a + q[1], 0) / poly.length] : d);
  const [fx, fy] = ctr(C.doorF, [L * 0.08, H * 0.5]);
  const [rx, ry] = ctr(C.doorR, [-L * 0.13, H * 0.5]);
  const [hx, hy] = ctr(C.hood, [L * 0.36, H * 0.62]);
  const [tx, ty] = ctr(C.trunk, [-L * 0.45, H * 0.7]);
  const wx = C.wheels ? C.wheels[0] : L / 2 - L * 0.19, wr = C.wheels ? C.wheels[2] : 0.35;
  const hotspots = {
    doorFL: new THREE.Vector3(fx, fy, -Wb / 2 - 0.06),
    doorFR: new THREE.Vector3(fx, fy, Wb / 2 + 0.06),
    doorRL: new THREE.Vector3(rx, ry, -Wb / 2 - 0.06),
    doorRR: new THREE.Vector3(rx, ry, Wb / 2 + 0.06),
    hood: new THREE.Vector3(hx, hy + 0.08, 0),
    trunk: car.category === 'sedan' ? new THREE.Vector3(tx, ty + 0.08, 0) : new THREE.Vector3(-L / 2 - 0.08, ty, 0),
    wheels: new THREE.Vector3(wx, wr, -Wb / 2 - 0.1),
    interior: new THREE.Vector3(0, H + 0.12, 0),
  };
  const focus = {
    doorFL: new THREE.Vector3(0.5, 0.45, -1), doorFR: new THREE.Vector3(0.5, 0.45, 1),
    doorRL: new THREE.Vector3(-0.3, 0.45, -1), doorRR: new THREE.Vector3(-0.3, 0.45, 1),
    hood: new THREE.Vector3(1, 1, 0.35), trunk: new THREE.Vector3(-1, 0.8, 0.35),
    wheels: new THREE.Vector3(0.35, 0.15, -1), interior: new THREE.Vector3(0.2, 1.2, -0.6),
  };
  // Место водителя
  let headPos = cfg.head ? new THREE.Vector3(...cfg.head) : null;
  if (!headPos) {
    let sw = null;
    src.traverse((o) => { if (!sw && /steer/i.test(o.name)) sw = o; });
    if (sw) {
      const p = new THREE.Box3().setFromObject(sw).applyMatrix4(rootInv).getCenter(new THREE.Vector3());
      headPos = new THREE.Vector3(p.x - 0.55, p.y + 0.28, p.z);
    } else if (C.doorF) {
      // глаза водителя: чуть впереди средней стойки, ~0.8 м над порогом
      const bx = Math.min(...C.doorF.map((q) => q[0])), sy = Math.min(...C.doorF.map((q) => q[1]));
      headPos = new THREE.Vector3(bx + 0.25, Math.min(sy + 0.8, H - 0.3), -0.37);
    } else headPos = new THREE.Vector3(fx - 0.35, H * 0.72, -0.37);
  }

  let style = 'real';
  function setStyle(name) {
    style = name;
    for (const m of meshes) {
      m.o.material = name === 'hologram' ? holo[m.kind] : name === 'xray' ? m.xray : m.orig;
    }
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
    wp.spinT += dt * ease(wp.t) * 6;
    for (const w of wheels) w.rotation.z = -wp.spinT;
  }
  function toggle(key, force) {
    const p = parts[key];
    if (!p) return false;
    p.target = force !== undefined ? (force ? 1 : 0) : p.target > 0.5 ? 0 : 1;
    return p.target === 1;
  }
  setStyle('real');
  return { root, parts, toggle, update, setStyle, hotspots, focus, headPos, dims: { L, W, H }, getStyle: () => style, isGlb: true, debug: () => ({ parts: Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, p.box ? [p.box.min.toArray().map((v) => +v.toFixed(2)), p.box.max.toArray().map((v) => +v.toFixed(2))] : p.available])), wheels: wheels.map((w) => w.position.toArray().map((v) => +v.toFixed(2))) }) };
}

function isAncestor(a, b) {
  let p = b.parent;
  while (p) { if (p === a) return true; p = p.parent; }
  return false;
}
