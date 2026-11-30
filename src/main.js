import './style.css';
import { CARS, CATEGORIES, CAR_BY_ID, parseCarId } from './data/cars.js';
import { PARTS, PART_ORDER, PART_SHORT } from './data/parts.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
// Базовый URL, на который ведут QR-коды. По умолчанию — текущий адрес приложения.
const QR_BASE = params.get('base') || import.meta.env.VITE_QR_BASE || location.origin + location.pathname;

let stage = null, Stage = null, buildCar = null, scanner = null;
let current = null; // { car, model }
let screen = 'catalog';
let style = 'real';
const modelCache = new Map();

// ---------- Каталог ----------
function renderCatalog() {
  const grid = $('#grid');
  grid.innerHTML = '';
  for (const cat of CATEGORIES) {
    const h = document.createElement('div');
    h.className = 'cat-title';
    h.textContent = cat.title;
    grid.appendChild(h);
    const wrap = document.createElement('div');
    wrap.className = 'cards';
    for (const car of CARS.filter((c) => c.category === cat.id)) {
      const b = document.createElement('button');
      b.className = 'carcard';
      b.dataset.car = car.id;
      b.innerHTML = `<div class="thumb"><img src="./photos/${car.id}.jpg" alt="${car.brand} ${car.model}" loading="lazy"><i class="badge">3D · AR</i></div><small>${car.brand}</small><b>${car.model}</b><span>${car.years} · от ${(car.power.match(/\d+/) || [''])[0]} л.с.</span>`;
      b.querySelector('img').onerror = () => renderThumb(car, b.querySelector('.thumb'));
      b.onclick = () => openCar(car.id);
      wrap.appendChild(b);
    }
    grid.appendChild(wrap);
  }
}

// Если фото нет — миниатюра рендерится из 3D-модели
async function renderThumb(car, el) {
  const { renderCarImage } = await import('./poster.js');
  const img = new Image();
  img.src = renderCarImage(car, 480, 270).toDataURL('image/webp', 0.85);
  el.querySelector('img')?.remove();
  el.prepend(img);
}

let creditsP = null;
export function loadCredits() {
  creditsP ??= fetch(`./photos/credits.json?v=${__BUILD__}`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return creditsP;
}

// ---------- 3D ----------
async function ensureStage() {
  if (stage) return stage;
  [{ Stage }, { buildCar }] = await Promise.all([import('./three/stage.js'), import('./three/carBuilder.js')]);
  stage = new Stage($('#gl'));
  window.__stage = stage;
  stage.onFrame = updateHotspots;
  stage.onPartTap = (k) => togglePart(k);
  return stage;
}

let modelIndexP = null;
const modelIndex = () => (modelIndexP ??= fetch(`./models/index.json?v=${__BUILD__}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
let modelCreditsP = null;
const modelCredits = () => (modelCreditsP ??= fetch(`./models/credits.json?v=${__BUILD__}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

// Реальная GLB-модель, если она есть, иначе — процедурная
function getModel(id) {
  if (!modelCache.has(id)) {
    if (modelCache.size >= 3) modelCache.delete(modelCache.keys().next().value);
    const car = CAR_BY_ID[id];
    const p = modelIndex().then(async (idx) => {
      if (!idx[id]) return buildCar(car);
      const { loadGlbCar } = await import('./three/glbCar.js');
      const bar = $('#loadBar');
      bar.classList.remove('hidden');
      try {
        return await loadGlbCar(car, idx[id], (f) => (bar.querySelector('i').style.width = `${Math.round(f * 100)}%`));
      } catch (e) {
        console.warn('GLB не загрузился, использую процедурную модель', e);
        return buildCar(car);
      } finally {
        bar.classList.add('hidden');
      }
    });
    modelCache.set(id, p);
  }
  return modelCache.get(id);
}

async function loadCar(id) {
  await ensureStage();
  const car = CAR_BY_ID[id];
  const model = await getModel(id);
  for (const k of PART_ORDER) model.toggle(k, false);
  current = { car, model };
  stage.setCar(model);
  $('#vBrand').textContent = car.brand;
  $('#vModel').textContent = car.model;
  document.title = `${car.brand} ${car.model} — AR Garage`;
  buildChips();
  buildHotspots();
  closeCard();
}

async function openCar(id) {
  setScreen('viewer');
  await loadCar(id);
  stage.setMode('viewer');
  stage.setStyle(style);
  history.replaceState(null, '', `?car=${id}`);
}

function setScreen(s) {
  screen = s;
  document.body.className = s;
  $('#catalog').classList.toggle('hidden', s !== 'catalog');
  $('#viewer').classList.toggle('hidden', s === 'catalog');
  $('#btnAR').classList.toggle('hidden', s === 'ar');
  $('#btnPin').classList.toggle('hidden', s !== 'ar');
  $('#btnReset').classList.toggle('hidden', s === 'ar');
  $('#arHint').classList.toggle('hidden', s !== 'ar');
  if (stage) stage.renderer.setAnimationLoop(s === 'catalog' ? null : () => stage._frame());
  if (s !== 'ar') stopAR();
}

// ---------- Детали ----------
function buildChips() {
  const el = $('#chips');
  el.innerHTML = '';
  for (const k of PART_ORDER) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.part = k;
    b.textContent = `${PARTS[k].icon} ${PART_SHORT[k]}`;
    b.onclick = () => togglePart(k);
    el.appendChild(b);
  }
  syncChips();
}

function isOpen(k) {
  if (!current) return false;
  if (k === 'interior') return stage.interior;
  return current.model.parts[k].target === 1;
}

function syncChips() {
  for (const b of document.querySelectorAll('.chip')) b.classList.toggle('on', isOpen(b.dataset.part));
  for (const b of document.querySelectorAll('.hs')) b.classList.toggle('on', isOpen(b.dataset.part));
  $('#btnInterior').classList.toggle('on', isOpen('interior'));
}

function togglePart(k, showCard = true) {
  if (!current) return;
  let open;
  if (k === 'interior') {
    open = !stage.interior;
    stage.setInterior(open);
    if (open && stage.mode !== 'viewer') toast('Салон в режиме «рентген»: кузов стал прозрачным');
  } else {
    open = current.model.toggle(k);
    if (open) stage.focusPart(k);
  }
  syncChips();
  if (showCard) showCard_(k);
}

function showCard_(k) {
  const p = PARTS[k], c = current.car;
  $('#pcTitle').textContent = `${p.icon} ${p.title}`;
  $('#pcText').textContent = p.text(c);
  $('#pcSteps').innerHTML = p.steps(c).map((s) => `<li>${s}</li>`).join('');
  const avail = current.model.parts[k]?.available !== false;
  $('#pcNote').classList.toggle('hidden', avail);
  $('#pcNote').textContent = k === 'interior'
    ? 'В этой 3D-модели (фотограмметрия) салон не смоделирован — видно только кузов изнутри; инструкция действует.'
    : 'В этой 3D-модели деталь не отделена от кузова, поэтому анимации нет — инструкция действует.';
  const btn = $('#pcToggle');
  const labels = k === 'interior' ? ['Выйти из салона', 'Войти в салон'] : k === 'wheels' ? ['Остановить', 'Показать диски'] : ['Закрыть', 'Открыть'];
  btn.textContent = isOpen(k) ? labels[0] : labels[1];
  btn.onclick = () => { togglePart(k, false); showCard_(k); };
  $('#partCard').classList.remove('hidden');
  $('#sheet').classList.add('hidden');
}
function closeCard() { $('#partCard').classList.add('hidden'); }

// Хотспоты — HTML-кнопки, привязанные к 3D-точкам
let hsEls = {};
function buildHotspots() {
  const layer = $('#hotspots');
  layer.innerHTML = '';
  hsEls = {};
  for (const k of PART_ORDER) {
    const b = document.createElement('button');
    b.className = 'hs';
    b.dataset.part = k;
    b.title = PARTS[k].title;
    b.textContent = '+';
    b.onclick = () => togglePart(k);
    layer.appendChild(b);
    hsEls[k] = b;
  }
}
function updateHotspots() {
  const pts = stage.projectHotspots();
  const hide = stage.interior && stage.mode !== 'ar';
  for (const [k, el] of Object.entries(hsEls)) {
    const p = pts[k];
    const vis = p && p.visible && !hide;
    el.classList.toggle('off', !vis);
    if (vis) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  }
  if (screen === 'ar') {
    const lost = !stage.arPose.has || performance.now() - stage.lastSeen > 1500;
    $('#arHint').classList.toggle('hidden', !lost || stage.mode === 'pinned');
  }
}

// ---------- Характеристики ----------
function showInfo() {
  if (!current) return;
  const c = current.car, d = c.dims;
  $('#shTitle').textContent = `${c.brand} ${c.model}`;
  const fig = $('#shPhoto');
  fig.querySelector('img').src = `./photos/${c.id}.jpg`;
  fig.querySelector('img').onerror = () => fig.classList.add('hidden');
  fig.classList.remove('hidden');
  const cap = fig.querySelector('figcaption');
  cap.textContent = '';
  const mc = $('#shModel');
  mc.textContent = '';
  if (current.model.isGlb) modelCredits().then((cr) => {
    const k = cr[c.id];
    if (!k) return;
    const a = document.createElement('a');
    a.href = k.source;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = `3D-модель: «${k.title}» — ${k.author} · ${k.license} · Sketchfab`;
    mc.appendChild(a);
    if (k.note) {
      const n = document.createElement('div');
      n.textContent = k.note;
      mc.appendChild(n);
    }
  });
  else mc.textContent = '3D-модель: процедурная (по реальным габаритам), точной свободной модели нет.';
  loadCredits().then((cr) => {
    const k = cr[c.id];
    if (!k) return;
    cap.innerHTML = '';
    const a = document.createElement('a');
    a.href = k.source;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = `Фото: ${k.author} · ${k.license} · Wikimedia Commons`;
    cap.appendChild(a);
  });
  $('#shSub').textContent = `${c.gen} · ${c.years}`;
  const rows = [
    ['Тип кузова', c.body], ['Двигатель', c.engine], ['Мощность', c.power], ['Крутящий момент', c.torque],
    ['Трансмиссия', c.transmission], ['Привод', c.drive], ['Разгон 0–100 км/ч', c.accel], ['Макс. скорость', c.vmax],
    ['Расход топлива', c.fuel], ['Длина × ширина × высота', `${d.L} × ${d.W} × ${d.H} мм`], ['Колёсная база', `${d.WB} мм`],
    ['Клиренс', `${d.GC} мм`], ['Снаряжённая масса', c.weight], ['Багажник', c.trunk], ['Топливный бак', c.fuelTank], ['Шины / диски', c.wheels], ['Годы выпуска', c.years],
  ];
  $('#shTable').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  $('#shNote').textContent = (c.note ? c.note + ' ' : '') + '«≈» — приблизительные данные: значения зависят от рынка, двигателя и комплектации.';
  $('#sheet').classList.remove('hidden');
  closeCard();
}

// ---------- AR ----------
let arCarId = null;
async function startAR() {
  await ensureStage();
  setScreen('ar');
  $('#arHintText').textContent = 'Наведите камеру на QR-код автомобиля';
  stage.resetAR();
  stage.setMode('ar');
  if (style === 'real') { style = 'hologram'; }
  stage.setStyle(style);
  arCarId = current?.car.id || null;
  if (!current) { $('#vBrand').textContent = 'AR-сканер'; $('#vModel').textContent = '—'; $('#chips').innerHTML = ''; }
  const { Scanner } = await import('./ar/scanner.js');
  if (!scanner) scanner = new Scanner($('#cam'), onScan);
  try {
    await scanner.start();
  } catch (e) {
    $('#arHintText').textContent = `Камера недоступна: ${e.message || e.name}. Откройте сайт по HTTPS и разрешите доступ к камере, либо выберите машину в каталоге.`;
  }
}
function stopAR() { scanner?.stop(); }

async function onScan(res) {
  if (!res || screen !== 'ar') return;
  const id = parseCarId(res.text);
  if (!id) { toast('Это не QR из каталога AR Garage'); return; }
  if (id !== arCarId) {
    arCarId = id;
    await loadCar(id);
    stage.resetAR();
    stage.setStyle(style);
    toast(`Найдено: ${CAR_BY_ID[id].brand} ${CAR_BY_ID[id].model}`);
    history.replaceState(null, '', `?car=${id}`);
  }
  if (stage.mode === 'ar') stage.updateAR(res.corners, $('#cam'));
}

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.add('hidden'), 2200);
}

// ---------- Постер ----------
async function openPoster() {
  const m = $('#posterModal');
  m.classList.remove('hidden');
  $('#pBase').textContent = QR_BASE;
  $('#pImg').removeAttribute('src');
  $('#pDownload').classList.add('hidden');
  const bar = $('#pProgress i');
  bar.style.width = '0';
  const { makePoster, canvasToBlob } = await import('./poster.js');
  const c = await makePoster({ base: QR_BASE, onProgress: (p) => (bar.style.width = `${p * 100}%`) });
  const blob = await canvasToBlob(c);
  const url = URL.createObjectURL(blob);
  $('#pImg').src = url;
  const a = $('#pDownload');
  a.href = url;
  a.classList.remove('hidden');
}

// ---------- Обработчики ----------
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (go === 'catalog') { setScreen('catalog'); history.replaceState(null, '', location.pathname); }
  if (go === 'scan') startAR();
  if (go === 'poster') openPoster();
  const close = e.target.closest('[data-close]')?.dataset.close;
  if (close) $('#' + close).classList.add('hidden');
});
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') $('#sheet').classList.add('hidden'); });
$('#btnBack').onclick = () => {
  if (screen === 'ar' && current) { setScreen('viewer'); stage.setMode('viewer'); stage.setStyle(style = 'real'); syncChips(); }
  else { setScreen('catalog'); history.replaceState(null, '', location.pathname); }
};
$('#btnInfo').onclick = showInfo;
$('#btnInterior').onclick = () => togglePart('interior');
$('#btnReset').onclick = () => { if (stage.interior) togglePart('interior', false); stage.resetView(); };
$('#btnAR').onclick = startAR;
$('#btnPin').onclick = () => {
  const pinned = stage.mode !== 'pinned';
  stage.setMode(pinned ? 'pinned' : 'ar');
  $('#btnPin').classList.toggle('on', pinned);
  $('#btnPin').textContent = pinned ? '📌 Открепить' : '📌 Закрепить';
  if (pinned) toast('Модель закреплена — вращайте её пальцем'); else stage.resetAR();
  syncChips();
};
$('#btnStyle').onclick = () => {
  style = style === 'hologram' ? 'real' : 'hologram';
  stage.setStyle(style);
  toast(style === 'hologram' ? 'Стиль: голограмма' : 'Стиль: реалистичный');
};

// ---------- Старт ----------
renderCatalog();
const startId = parseCarId(params.get('car') || '');
if (startId) {
  openCar(startId).then(() => toast('Нажмите «📷 AR» и наведите камеру на QR-код'));
} else setScreen('catalog');

if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:') {
  // При обновлении сайта новый service worker сразу берёт управление — перезагружаем страницу один раз,
  // чтобы на телефоне не оставались старые файлы из кэша
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}

// Для скрипта экспорта постера (headless Chrome)
window.__makePosterDataURL = async (base) => {
  const { makePoster } = await import('./poster.js');
  const c = await makePoster({ base: base || QR_BASE });
  return c.toDataURL('image/png');
};
