import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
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
const PART_RX = {
  doorFL: /door.*(f.?l|front.?left|lf|_fl|left.?front)|(f.?l|lf).*door/i,
  doorFR: /door.*(f.?r|front.?right|rf|_fr|right.?front)|(f.?r|rf).*door/i,
  doorRL: /door.*(r.?l|rear.?left|lr|_rl|left.?rear|back.?left)|(r.?l|lr).*door/i,
  doorRR: /door.*(r.?r|rear.?right|_rr|right.?rear|back.?right)|(rr).*door/i,
  hood: /hood|bonnet|капот/i,
  trunk: /trunk|boot|tailgate|hatch|lid|багаж/i,
};

/**
 * cfg: { file, rotY (градусы, чтобы перед машины смотрел в +X), parts: { doorFL: ['имя узла', ...], ... } }
 * dims: реальные габариты (мм) — модель масштабируется под реальную длину.
 */
export async function loadGlbCar(car, cfg, onProgress) {
  const gltf = await new Promise((res, rej) => loader.load(cfg.file, res, (e) => e.total && onProgress?.(e.loaded / e.total), rej));
  const src = gltf.scene;
  const root = new THREE.Group();
  root.name = car.id;
  const holder = new THREE.Group();
  holder.add(src);
  root.add(holder);
  root.updateMatrixWorld(true);
  // Длинная ось машины — вдоль X; cfg.rotY (0/180) разворачивает перёд в +X
  {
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

  // Материалы: оригинал / голограмма / рентген
  const holo = { body: holoMat('#38e1ff', 0.03), glass: holoMat('#7fd8ff', 0), light: holoMat('#bff4ff', 0.15), interior: holoMat('#2fb8ff', 0.08), wheel: holoMat('#1fa6d6', 0.1) };
  const meshes = [];
  src.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = true;
    const names = `${o.name} ${o.parent?.name || ''} ${(Array.isArray(o.material) ? o.material : [o.material]).map((m) => m?.name).join(' ')}`;
    const kind = RX.glass.test(names) || (o.material?.transparent && o.material.opacity < 0.9) ? 'glass' : RX.light.test(names) ? 'light' : RX.interior.test(names) ? 'interior' : RX.wheel.test(names) ? 'wheel' : 'body';
    const orig = o.material;
    const xray = (Array.isArray(orig) ? orig : [orig]).map((m) => {
      if (kind === 'interior' || kind === 'wheel') return m;
      const x = m.clone();
      x.transparent = true;
      x.opacity = kind === 'glass' ? 0.05 : 0.15;
      x.depthWrite = false;
      return x;
    });
    if (orig && !Array.isArray(orig) && orig.map) orig.map.anisotropy = 4;
    meshes.push({ o, kind, orig, xray: Array.isArray(orig) ? xray : xray[0] });
  });

  // Интерактивные части: ищем узлы по конфигу или по именам
  const findNodes = (key) => {
    const names = cfg.parts?.[key];
    const out = [];
    src.traverse((o) => {
      if (names ? names.includes(o.name) : PART_RX[key]?.test(o.name)) out.push(o);
    });
    // убираем вложенные (берём верхний уровень)
    return out.filter((n) => !out.some((m) => m !== n && isAncestor(m, n)));
  };
  const parts = {};
  const mkPivot = (key, nodes, hinge, axis, angle) => {
    if (!nodes.length) return null;
    const b = new THREE.Box3();
    nodes.forEach((n) => b.expandByObject(n));
    const p = new THREE.Vector3(
      hinge.x === 'max' ? b.max.x : hinge.x === 'min' ? b.min.x : (b.min.x + b.max.x) / 2,
      hinge.y === 'max' ? b.max.y : (b.min.y + b.max.y) / 2,
      hinge.z === 'out' ? (b.min.z + b.max.z > 0 ? b.max.z : b.min.z) : (b.min.z + b.max.z) / 2,
    );
    const pivot = new THREE.Group();
    pivot.position.copy(root.worldToLocal(p.clone()));
    root.add(pivot);
    pivot.updateMatrixWorld(true);
    nodes.forEach((n) => pivot.attach(n));
    pivot.traverse((o) => (o.userData.part = key));
    return { obj: pivot, axis, angle, t: 0, target: 0, available: true };
  };
  for (const [k, side] of [['doorFL', -1], ['doorFR', 1], ['doorRL', -1], ['doorRR', 1]]) {
    parts[k] = mkPivot(k, findNodes(k), { x: 'max', z: 'out' }, 'y', side < 0 ? -1.1 : 1.1);
  }
  parts.hood = mkPivot('hood', findNodes('hood'), { x: 'min', y: 'max' }, 'z', 0.85);
  parts.trunk = mkPivot('trunk', findNodes('trunk'), { x: 'max', y: 'max' }, 'z', car.category === 'sedan' ? -0.95 : -1.2);
  for (const k of Object.keys(parts)) if (!parts[k]) parts[k] = { t: 0, target: 0, available: false };

  // Колёса: верхние узлы, похожие на колёса; вращение вокруг собственной оси (поперёк машины)
  const wheelNodes = [];
  src.traverse((o) => {
    const names = cfg.wheels;
    if (names ? names.includes(o.name) : /^(wheel|tire|tyre)[^a-z]*(f|r)?.?(l|r)?$|wheel.?(fl|fr|rl|rr|lf|rf|lr|rr)\b|^wheel_?\d$/i.test(o.name)) wheelNodes.push(o);
  });
  const wheelTop = wheelNodes.filter((n) => !wheelNodes.some((m) => m !== n && isAncestor(m, n)));
  const wheels = wheelTop.map((n) => {
    const b = new THREE.Box3().setFromObject(n);
    const piv = new THREE.Group();
    piv.position.copy(root.worldToLocal(b.getCenter(new THREE.Vector3())));
    root.add(piv);
    piv.updateMatrixWorld(true);
    piv.attach(n);
    piv.traverse((o) => (o.userData.part = 'wheels'));
    return piv;
  });
  parts.wheels = { t: 0, target: 0, spinT: 0, available: wheels.length > 0 };
  parts.interior = { t: 0, target: 0, available: true };

  // Точки и ракурсы
  const xa = L * 0.18, xb = -L * 0.03, xc = -L * 0.22, belt = H * 0.6;
  const hotspots = {
    doorFL: new THREE.Vector3((xa + xb) / 2, belt - 0.1, -W / 2 - 0.06),
    doorFR: new THREE.Vector3((xa + xb) / 2, belt - 0.1, W / 2 + 0.06),
    doorRL: new THREE.Vector3((xb + xc) / 2, belt - 0.1, -W / 2 - 0.06),
    doorRR: new THREE.Vector3((xb + xc) / 2, belt - 0.1, W / 2 + 0.06),
    hood: new THREE.Vector3(L * 0.36, H * 0.62, 0),
    trunk: car.category === 'sedan' ? new THREE.Vector3(-L * 0.42, H * 0.72, 0) : new THREE.Vector3(-L / 2 - 0.08, H * 0.7, 0),
    wheels: new THREE.Vector3(L / 2 - L * 0.19, H * 0.2, -W / 2 - 0.08),
    interior: new THREE.Vector3(0, H + 0.12, 0),
  };
  const focus = {
    doorFL: new THREE.Vector3(0.5, 0.45, -1), doorFR: new THREE.Vector3(0.5, 0.45, 1),
    doorRL: new THREE.Vector3(-0.3, 0.45, -1), doorRR: new THREE.Vector3(-0.3, 0.45, 1),
    hood: new THREE.Vector3(1, 1, 0.35), trunk: new THREE.Vector3(-1, 0.8, 0.35),
    wheels: new THREE.Vector3(0.35, 0.15, -1), interior: new THREE.Vector3(0.2, 1.2, -0.6),
  };
  // Место водителя: от руля (если узел найден) назад и вверх
  let headPos = cfg.head ? new THREE.Vector3(...cfg.head) : null;
  if (!headPos) {
    let sw = null;
    src.traverse((o) => { if (!sw && /steer/i.test(o.name)) sw = o; });
    if (sw) {
      const p = root.worldToLocal(new THREE.Box3().setFromObject(sw).getCenter(new THREE.Vector3()));
      headPos = new THREE.Vector3(p.x - 0.55, p.y + 0.28, p.z);
    } else headPos = new THREE.Vector3(L * 0.02, H * 0.74, -W * 0.2);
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
  return { root, parts, toggle, update, setStyle, hotspots, focus, headPos, dims: { L, W, H }, getStyle: () => style, isGlb: true };
}

function isAncestor(a, b) {
  let p = b.parent;
  while (p) { if (p === a) return true; p = p.parent; }
  return false;
}
