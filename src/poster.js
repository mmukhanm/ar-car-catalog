import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import QRCode from 'qrcode';
import { CARS, CATEGORIES } from './data/cars.js';
import { buildCar } from './three/carBuilder.js';

// Постер каталога A4 (2480×3508, 300 dpi) с рендерами машин и QR-кодами. Экспорт в PNG.

let off = null;
function offscreen() {
  if (off) return off;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x202530, 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(4, 8, 5);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  off = { renderer, scene, camera };
  return off;
}

/** Рендер машины в картинку (canvas). Используется для миниатюр каталога и постера. */
export function renderCarImage(car, w = 480, h = 270) {
  const { renderer, scene, camera } = offscreen();
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  const m = buildCar(car);
  scene.add(m.root);
  const { L, H } = m.dims;
  camera.aspect = w / h;
  camera.position.set(L * 0.98, H * 0.95, L * 1.12);
  camera.lookAt(0, H * 0.4, 0);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(renderer.domElement, 0, 0);
  scene.remove(m.root);
  m.root.traverse((o) => o.isMesh && o.geometry.type !== 'BoxGeometry' && o.geometry.dispose());
  return c;
}

export function carUrl(base, id) {
  const u = new URL(base, location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('car', id);
  return u.toString();
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const FONT = '"Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", "DejaVu Sans", sans-serif';

function loadImg(src) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}

export async function makePoster({ base, onProgress } = {}) {
  const credits = await fetch('./photos/credits.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const W = 2480, H = 3508;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  // Фон
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#050913');
  bg.addColorStop(0.5, '#0a1428');
  bg.addColorStop(1, '#050913');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 180, 50, W / 2, 180, 1400);
  glow.addColorStop(0, 'rgba(56,225,255,0.28)');
  glow.addColorStop(1, 'rgba(56,225,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(56,225,255,0.06)';
  g.lineWidth = 2;
  for (let x = 0; x < W; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 80) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

  // Заголовок
  g.textAlign = 'center';
  g.fillStyle = '#38e1ff';
  g.font = `600 44px ${FONT}`;
  g.fillText('A R   G A R A G E   ·   2 0 2 4 – 2 0 2 6', W / 2, 150);
  g.fillStyle = '#ffffff';
  g.font = `800 170px ${FONT}`;
  g.shadowColor = 'rgba(56,225,255,0.65)';
  g.shadowBlur = 40;
  g.fillText('AR-АВТОКАТАЛОГ', W / 2, 330);
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(220,235,255,0.82)';
  g.font = `400 52px ${FONT}`;
  g.fillText('Наведите камеру на QR-код — автомобиль появится голограммой.', W / 2, 425);
  g.fillText('Откройте двери, капот, багажник и загляните в салон в 3D.', W / 2, 492);

  const margin = 110, gap = 40, cols = 4;
  const cw = (W - margin * 2 - gap * (cols - 1)) / cols, ch = 800;
  let y = 560;
  let done = 0;
  for (const cat of CATEGORIES) {
    g.textAlign = 'left';
    g.fillStyle = '#38e1ff';
    g.font = `700 60px ${FONT}`;
    g.fillText(cat.title.toUpperCase(), margin, y + 55);
    g.fillStyle = 'rgba(56,225,255,0.35)';
    const tw = g.measureText(cat.title.toUpperCase()).width;
    g.fillRect(margin + tw + 30, y + 35, W - margin * 2 - tw - 30, 3);
    y += 90;
    const cars = CARS.filter((x) => x.category === cat.id);
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const x = margin + i * (cw + gap);
      // Карточка
      rr(g, x, y, cw, ch, 36);
      const cg = g.createLinearGradient(0, y, 0, y + ch);
      cg.addColorStop(0, 'rgba(255,255,255,0.08)');
      cg.addColorStop(1, 'rgba(255,255,255,0.03)');
      g.fillStyle = cg;
      g.fill();
      g.strokeStyle = 'rgba(56,225,255,0.45)';
      g.lineWidth = 3;
      g.stroke();
      // Фото (Wikimedia Commons) или, если его нет, рендер 3D-модели
      const pw = cw - 20, ph = (pw * 9) / 16, px = x + 10, py = y + 10;
      const photo = await loadImg(`./photos/${car.id}.jpg`);
      g.save();
      rr(g, px, py, pw, ph, 28);
      g.clip();
      if (photo) {
        const s = Math.max(pw / photo.width, ph / photo.height);
        const sw = pw / s, sh = ph / s;
        g.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) / 2, sw, sh, px, py, pw, ph);
        const k = credits[car.id];
        if (k) {
          const grd = g.createLinearGradient(0, py + ph - 50, 0, py + ph);
          grd.addColorStop(0, 'rgba(0,0,0,0)');
          grd.addColorStop(1, 'rgba(0,0,0,0.7)');
          g.fillStyle = grd;
          g.fillRect(px, py + ph - 50, pw, 50);
          g.fillStyle = 'rgba(255,255,255,0.85)';
          g.font = `400 17px ${FONT}`;
          g.textAlign = 'left';
          let t = `Фото: ${k.author} · ${k.license}`;
          while (g.measureText(t).width > pw - 24 && t.length > 10) t = t.slice(0, -2);
          g.fillText(t, px + 12, py + ph - 12);
        }
      } else {
        g.drawImage(renderCarImage(car, 960, 540), px, py, pw, ph);
      }
      g.restore();
      g.strokeStyle = 'rgba(56,225,255,0.35)';
      g.lineWidth = 2;
      rr(g, px, py, pw, ph, 28);
      g.stroke();
      // Подписи
      g.textAlign = 'center';
      g.fillStyle = 'rgba(200,220,255,0.75)';
      g.font = `600 34px ${FONT}`;
      g.fillText(car.brand.toUpperCase(), x + cw / 2, y + 330);
      g.fillStyle = '#fff';
      let fs = 56;
      g.font = `800 ${fs}px ${FONT}`;
      while (g.measureText(car.model).width > cw - 40 && fs > 30) { fs -= 2; g.font = `800 ${fs}px ${FONT}`; }
      g.fillText(car.model, x + cw / 2, y + 390);
      g.fillStyle = '#38e1ff';
      g.font = `500 32px ${FONT}`;
      g.fillText(`${car.years} · ${car.gen.split(' (')[0]}`, x + cw / 2, y + 432);
      // QR
      const qs = 310;
      const qx = x + (cw - qs) / 2, qy = y + 458;
      rr(g, qx - 14, qy - 14, qs + 28, qs + 28, 22);
      g.fillStyle = '#fff';
      g.fill();
      const qc = document.createElement('canvas');
      await QRCode.toCanvas(qc, carUrl(base, car.id), { margin: 1, width: qs, errorCorrectionLevel: 'M', color: { dark: '#0a0f1e', light: '#ffffff' } });
      g.drawImage(qc, qx, qy, qs, qs);
      done++;
      onProgress?.(done / CARS.length);
      await new Promise((r) => setTimeout(r, 0));
    }
    y += ch + 30;
  }

  // Подвал
  g.textAlign = 'center';
  g.fillStyle = 'rgba(220,235,255,0.7)';
  g.font = `400 36px ${FONT}`;
  g.fillText('1. Отсканируйте QR камерой телефона  ·  2. Разрешите доступ к камере  ·  3. Наведите камеру на этот же QR', W / 2, H - 95);
  g.fillStyle = 'rgba(220,235,255,0.45)';
  g.font = `400 22px ${FONT}`;
  g.fillText('Фото: Wikimedia Commons, лицензии CC BY-SA / CC0, авторы указаны на снимках. Характеристики приблизительные.', W / 2, H - 140);
  g.fillStyle = 'rgba(56,225,255,0.8)';
  g.font = `500 32px ${FONT}`;
  g.fillText(new URL(base, location.href).host + new URL(base, location.href).pathname, W / 2, H - 45);
  return c;
}

export function canvasToBlob(c) {
  return new Promise((r) => c.toBlob(r, 'image/png'));
}
