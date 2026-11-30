import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { holoUniforms, makeShadowTexture } from './materials.js';
import { poseFromCorners } from '../ar/pose.js';

const isMobile = matchMedia('(pointer: coarse)').matches;

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.6 : 2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 2, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xdfefff, 0x202530, 0.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 8, 5);
    this.scene.add(sun);

    this.holder = new THREE.Group(); // машина + подставка
    this.scene.add(this.holder);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
    this.arCamera = new THREE.PerspectiveCamera(50, 1, 0.01, 100);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.addEventListener('start', () => (this.tween = null));

    this.mode = 'viewer'; // viewer | ar | pinned
    this.style = 'real';
    this.interior = false;
    this.model = null;
    this.clock = new THREE.Clock();
    this.onFrame = null;
    this.onPartTap = null;

    // AR-поза
    this.arTarget = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
    this.arPose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), has: false };
    this.arLocal = new THREE.Matrix4();
    this.arScale = 1.35; // длина машины в «сторонах QR»
    this.lastSeen = 0;

    this._initTap();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this._frame());
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    for (const c of [this.camera, this.arCamera]) { c.aspect = w / h; c.updateProjectionMatrix(); }
    this.size = { w, h };
  }

  setCar(model) {
    if (this.model) this.holder.remove(this.model.root, this.base);
    this.model = model;
    this.holder.add(model.root);
    const { L, W, H } = model.dims;
    // Тень и голо-подставка
    if (!this.shadowTex) this.shadowTex = makeShadowTexture();
    this.base?.traverse((o) => o.geometry?.dispose());
    this.base = makeHoloBase(L, W, this.shadowTex);
    this.holder.add(this.base);
    this.interior = false;
    this.applyStyle();
    this.resetView(true);
    this.arLocal.compose(new THREE.Vector3(0, 0.03, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.6), new THREE.Vector3(1, 1, 1).multiplyScalar(this.arScale / L));
    holoUniforms.uScale.value = this.mode === 'ar' ? this.arScale / L : 1;
    this.H = H;
  }

  setStyle(style) { this.style = style; this.applyStyle(); }
  applyStyle() {
    if (!this.model) return;
    const s = this.style === 'hologram' ? 'hologram' : this.interior && this.mode !== 'viewer' ? 'xray' : this.style;
    this.model.setStyle(s);
    this.base.userData.holo.visible = this.style === 'hologram';
    this.base.userData.shadow.visible = this.style !== 'hologram';
  }

  setMode(mode) {
    this.mode = mode;
    this.controls.enabled = mode !== 'ar';
    if (mode === 'ar') {
      this.holder.matrixAutoUpdate = false;
      this.holder.visible = this.arPose.has;
      holoUniforms.uScale.value = this.model ? this.arScale / this.model.dims.L : 1;
    } else {
      this.holder.matrixAutoUpdate = true;
      this.holder.position.set(0, 0, 0);
      this.holder.quaternion.identity();
      this.holder.scale.set(1, 1, 1);
      this.holder.visible = true;
      holoUniforms.uScale.value = 1;
      if (mode === 'pinned') this.resetView(true);
    }
    if (this.interior) this.setInterior(false);
    this.applyStyle();
  }

  resetView(instant) {
    if (!this.model) return;
    const { L, H } = this.model.dims;
    const c = this.controls;
    const need = this._fitDistance();
    c.minDistance = L * 0.55;
    c.maxDistance = Math.max(L * 3, need * 1.5);
    c.maxPolarAngle = 1.5;
    c.rotateSpeed = 0.8;
    c.enableZoom = true;
    this.camera.near = 0.05;
    this.camera.updateProjectionMatrix();
    const target = new THREE.Vector3(0, H * 0.42, 0);
    const pos = new THREE.Vector3(L * 0.95, H * 1.15, L * 1.05).sub(target);
    pos.setLength(Math.max(pos.length(), need)).add(target);
    if (instant) {
      c.target.copy(target);
      this.camera.position.copy(pos);
      this.tween = null;
    } else this._tweenTo(pos, target);
  }

  focusPart(key) {
    if (!this.model || this.mode === 'ar' || this.interior) return;
    const hp = this.model.hotspots[key], dir = this.model.focus[key];
    if (!hp || !dir) return;
    const d = Math.max(this.model.dims.L * 1.15, this._fitDistance() * 0.8);
    const target = hp.clone().multiplyScalar(0.45).setY(Math.max(hp.y * 0.75, 0.45));
    this._tweenTo(target.clone().add(dir.clone().normalize().multiplyScalar(d)), target);
  }

  /** Дистанция, при которой машина целиком помещается по ширине экрана (важно для портретного телефона). */
  _fitDistance() {
    const cam = this.camera;
    cam.fov = cam.aspect < 0.8 ? 50 : 38;
    cam.updateProjectionMatrix();
    const hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect);
    return (0.62 * this.model.dims.L) / Math.tan(hf / 2);
  }

  setInterior(on) {
    if (!this.model) return;
    this.interior = on;
    const c = this.controls;
    if (this.mode === 'ar') { this.applyStyle(); return; }
    if (on) {
      const head = this.model.headPos.clone();
      this.tween = null;
      this.camera.near = 0.01;
      this.camera.updateProjectionMatrix();
      c.minDistance = c.maxDistance = 0.02;
      c.enableZoom = false;
      c.maxPolarAngle = Math.PI - 0.2;
      c.rotateSpeed = -0.35;
      c.target.copy(head).add(new THREE.Vector3(0.02, -0.002, 0));
      this.camera.position.copy(head);
    } else this.resetView(true);
    this.applyStyle();
  }

  _tweenTo(pos, target) {
    this.tween = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos, t1: target, t: 0 };
  }

  /** corners — углы QR в пикселях видео; video — элемент <video> (object-fit: cover). */
  updateAR(corners, video) {
    const vw = video.videoWidth, vh = video.videoHeight;
    const { w, h } = this.size;
    const s = Math.max(w / vw, h / vh);
    const ox = (w - vw * s) / 2, oy = (h - vh * s) / 2;
    const scr = corners.map(([x, y]) => [x * s + ox, y * s + oy]);
    const f = 0.8 * Math.max(vw, vh) * s;
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / 2 / f));
    if (Math.abs(this.arCamera.fov - fov) > 0.01) { this.arCamera.fov = fov; this.arCamera.updateProjectionMatrix(); }
    const m = poseFromCorners(scr, f, w / 2, h / 2);
    if (!m) return;
    const sc = new THREE.Vector3();
    m.decompose(this.arTarget.pos, this.arTarget.quat, sc);
    if (!this.arPose.has) {
      this.arPose.pos.copy(this.arTarget.pos);
      this.arPose.quat.copy(this.arTarget.quat);
      this.arPose.has = true;
    }
    this.lastSeen = performance.now();
    if (this.mode === 'ar') this.holder.visible = true;
  }

  resetAR() {
    this.arPose.has = false;
    if (this.mode === 'ar') this.holder.visible = false;
  }

  _frame() {
    const dt = Math.min(this.clock.getDelta(), 0.25); // на медленных телефонах анимация не должна «залипать»
    holoUniforms.uTime.value += dt;
    this.model?.update(dt);
    if (this.base) this.base.userData.update(dt);
    let cam = this.camera;
    if (this.mode === 'ar') {
      cam = this.arCamera;
      if (this.arPose.has) {
        const a = 1 - Math.exp(-dt * 12);
        this.arPose.pos.lerp(this.arTarget.pos, a);
        this.arPose.quat.slerp(this.arTarget.quat, a);
        const bob = Math.sin(holoUniforms.uTime.value * 1.6) * 0.02;
        const pm = new THREE.Matrix4().compose(this.arPose.pos, this.arPose.quat, new THREE.Vector3(1, 1, 1));
        const lift = new THREE.Matrix4().makeTranslation(0, this.style === 'hologram' ? 0.04 + bob : 0, 0);
        this.holder.matrix.copy(pm).multiply(lift).multiply(this.arLocal);
        this.holder.matrixWorldNeedsUpdate = true;
      }
    } else {
      if (this.tween) {
        const tw = this.tween;
        tw.t = Math.min(1, tw.t + dt * 1.4);
        const e = 1 - Math.pow(1 - tw.t, 3);
        this.camera.position.lerpVectors(tw.p0, tw.p1, e);
        this.controls.target.lerpVectors(tw.t0, tw.t1, e);
        if (tw.t >= 1) this.tween = null;
      }
      this.controls.update();
    }
    this.renderer.render(this.scene, cam);
    this.activeCamera = cam;
    this.onFrame?.();
  }

  /** Экранные координаты хотспотов (для HTML-кнопок поверх 3D). */
  projectHotspots() {
    const out = {};
    if (!this.model || !this.holder.visible) return out;
    const cam = this.activeCamera || this.camera;
    const { w, h } = this.size;
    this.model.root.updateMatrixWorld();
    for (const [k, p] of Object.entries(this.model.hotspots)) {
      const v = p.clone().applyMatrix4(this.model.root.matrixWorld);
      const camSpace = v.clone().applyMatrix4(cam.matrixWorldInverse);
      v.project(cam);
      out[k] = { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: camSpace.z < 0 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
    }
    return out;
  }

  _initTap() {
    const ray = new THREE.Raycaster();
    let down = null;
    this.canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
    this.canvas.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || !this.model) return;
      const r = this.canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.activeCamera || this.camera);
      const hit = ray.intersectObject(this.model.root, true).find((i) => i.object.userData.part && i.object.visible);
      if (hit) this.onPartTap?.(hit.object.userData.part);
    });
  }
}

function makeHoloBase(L, W, shadowTex) {
  const g = new THREE.Group();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.25, W * 1.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  g.add(shadow);

  const holo = new THREE.Group();
  const r = L * 0.62;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x38e1ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.96, r, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(r * 0.7, r * 0.72, 64, 1, 0, Math.PI * 1.4), ringMat);
  ring2.rotation.x = -Math.PI / 2;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: 0x0a4d66, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2;
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uTime: holoUniforms.uTime },
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uTime; varying float vY; void main(){ float a = (1.0 - vY) * 0.28 * (0.85 + 0.15*sin(uTime*5.0)); gl_FragColor = vec4(0.22,0.88,1.0,a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, L * 0.35, 48, 1, true), coneMat);
  cone.position.y = L * 0.175;
  holo.add(disc, ring, ring2, cone);
  g.add(holo);
  g.userData = { holo, shadow, update: (dt) => { ring2.rotation.z += dt * 0.8; } };
  return g;
}
