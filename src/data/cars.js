// Каталог 12 автомобилей.
// Характеристики собраны из открытых источников (сайты производителей, auto-data.net, Wikipedia).
// Значения, помеченные «≈», приблизительные: зависят от рынка, комплектации и года.
// dims: L/W/H/WB/GC — длина, ширина, высота, колёсная база, клиренс (мм).
// style — параметры процедурной 3D-модели (цвет, диски, оптика, решётка).

export const CATEGORIES = [
  { id: 'sedan', title: 'Седаны' },
  { id: 'crossover', title: 'Кроссоверы' },
  { id: 'suv', title: 'Внедорожники' },
];

export const CARS = [
  {
    id: 'elantra', brand: 'Hyundai', model: 'Elantra', gen: 'CN7 рестайлинг', years: '2024–2026',
    category: 'sedan', body: 'Седан, 4 двери, 5 мест',
    engine: '1.6 MPi (Gamma) / 2.0 MPi (Nu)', power: '128 / 150 л.с.', torque: '155 / 192 Н·м',
    transmission: '6АТ / вариатор IVT', drive: 'Передний (FWD)',
    accel: '≈ 10.5–11.5 с', vmax: '≈ 200 км/ч', fuel: '≈ 6.5–7.2 л/100 км (смешанный)',
    dims: { L: 4710, W: 1825, H: 1420, WB: 2720, GC: 150 }, weight: '≈ 1250–1350 кг', trunk: '474 л',
    wheels: '16–17″ (205/55 R16, 225/45 R17)', fuelTank: '47 л',
    style: { color: '#8d9096', interior: '#1b1c20', spokes: 5, rimColor: '#c9ccd2', grille: 'wide', lights: 'bar', tail: 'bar', wheelR: 0.32 },
  },
  {
    id: 'sonata', brand: 'Hyundai', model: 'Sonata', gen: 'DN8 рестайлинг', years: '2024–2026',
    category: 'sedan', body: 'Седан (фастбэк-силуэт), 4 двери, 5 мест',
    engine: '2.0 MPi / 2.5 Smartstream GDi / 2.5T (N Line)', power: '150 / 180–191 / 290 л.с.', torque: '192 / 246 / 422 Н·м',
    transmission: '6АТ / 8АТ / 8DCT', drive: 'Передний (AWD для 2.5 в США)',
    accel: '≈ 6.0–10.5 с', vmax: '≈ 210–250 км/ч', fuel: '≈ 7.0–8.5 л/100 км',
    dims: { L: 4910, W: 1860, H: 1445, WB: 2840, GC: 155 }, weight: '≈ 1450–1600 кг', trunk: '≈ 450 л',
    wheels: '17–19″ (235/45 R18)', fuelTank: '60 л',
    style: { color: '#e9e9ea', interior: '#2a2724', spokes: 10, rimColor: '#3a3d43', grille: 'wide', lights: 'bar', tail: 'bar', wheelR: 0.335 },
  },
  {
    id: 'k5', brand: 'Kia', model: 'K5', gen: 'DL3 рестайлинг', years: '2024–2026',
    category: 'sedan', body: 'Седан, 4 двери, 5 мест',
    engine: '2.0 MPi / 2.5 GDi / 1.6 T-GDi', power: '150 / 194 / 180 л.с.', torque: '192 / 246 / 265 Н·м',
    transmission: '6АТ / 8АТ', drive: 'Передний (AWD — опция на некоторых рынках)',
    accel: '≈ 8.6–10.6 с', vmax: '≈ 210 км/ч', fuel: '≈ 7.0–8.2 л/100 км',
    dims: { L: 4905, W: 1860, H: 1445, WB: 2850, GC: 155 }, weight: '≈ 1450–1550 кг', trunk: '480 л',
    wheels: '17–19″ (235/45 R18)', fuelTank: '60 л',
    style: { color: '#e8e8ea', interior: '#141416', spokes: 6, rimColor: '#2c2e33', grille: 'tiger', lights: 'strip', tail: 'bar', wheelR: 0.335 },
  },
  {
    id: 'camry', brand: 'Toyota', model: 'Camry', gen: 'XV80 (9-е поколение)', years: '2024–2026',
    category: 'sedan', body: 'Седан, 4 двери, 5 мест',
    engine: '2.5 Dynamic Force гибрид (A25A-FXS) / 2.0 и 2.5 бензин (СНГ, Ближний Восток)', power: '225 л.с. (FWD) / 232 л.с. (AWD) гибрид; ≈ 200 л.с. 2.5 бензин',
    torque: '≈ 221 Н·м (ДВС) + электромоторы', transmission: 'e-CVT (гибрид) / 8АТ (бензин)', drive: 'Передний или полный (E-Four)',
    accel: '≈ 7.0–8.0 с', vmax: '≈ 180–210 км/ч', fuel: '≈ 4.5–5.2 л/100 км (гибрид)',
    dims: { L: 4915, W: 1840, H: 1445, WB: 2825, GC: 145 }, weight: '≈ 1600–1700 кг', trunk: '≈ 428 л',
    wheels: '16–19″ (235/40 R19 у XSE)', fuelTank: '50 л',
    style: { color: '#e4e5e7', interior: '#3a2a22', spokes: 10, rimColor: '#9aa0a8', grille: 'hammer', lights: 'strip', tail: 'bar', wheelR: 0.335 },
  },
  {
    id: 'mufasa', brand: 'Hyundai', model: 'Mufasa', gen: 'NU2 (Beijing Hyundai)', years: '2024–2025',
    category: 'crossover', body: 'Кроссовер, 5 дверей, 5 мест',
    engine: '2.0 Smartstream MPi, 4 цил.', power: '160 л.с. при 6500 об/мин', torque: '193 Н·м при 4500 об/мин',
    transmission: '6АТ', drive: 'Передний (FWD)',
    accel: '≈ 11 с', vmax: '187 км/ч', fuel: '7.3–7.4 л/100 км (WLTC)',
    dims: { L: 4475, W: 1850, H: 1685, WB: 2680, GC: 170 }, weight: '1440–1460 кг', trunk: '≈ 440 л',
    wheels: '18–19″', fuelTank: '≈ 50 л',
    style: { color: '#e6e6e4', interior: '#1a1a1d', spokes: 5, rimColor: '#2b2d31', grille: 'wide', lights: 'bar', tail: 'bar', wheelR: 0.355 },
  },
  {
    id: 'tucson', brand: 'Hyundai', model: 'Tucson', gen: 'NX4 рестайлинг', years: '2025–2026',
    category: 'crossover', body: 'Кроссовер, 5 дверей, 5 мест',
    engine: '2.0 MPi / 2.5 GDi / 1.6 T-GDi HEV', power: '150 / 190 / 231 л.с.', torque: '192 / 247 / 350 Н·м',
    transmission: '6АТ / 8АТ / 6АТ (гибрид)', drive: 'Передний или полный HTRAC',
    accel: '≈ 8.0–11.5 с', vmax: '≈ 185–195 км/ч', fuel: '≈ 6.0–8.9 л/100 км',
    dims: { L: 4640, W: 1865, H: 1665, WB: 2755, GC: 181 }, weight: '≈ 1500–1700 кг', trunk: '577–620 л',
    wheels: '17–19″ (235/55 R19)', fuelTank: '54 л',
    style: { color: '#6b6560', interior: '#151517', spokes: 6, rimColor: '#c7cbd1', grille: 'parametric', lights: 'bar', tail: 'split', wheelR: 0.365 },
  },
  {
    id: 'sportage', brand: 'Kia', model: 'Sportage', gen: 'NQ5 (5-е поколение)', years: '2024–2026',
    category: 'crossover', body: 'Кроссовер, 5 дверей, 5 мест',
    engine: '2.0 MPi / 2.5 GDi / 1.6 T-GDi (MHEV/HEV)', power: '150 / 180–187 / 180–231 л.с.', torque: '192 / 241 / 265–350 Н·м',
    transmission: '6АТ / 8АТ / 7DCT', drive: 'Передний или полный',
    accel: '≈ 8.0–11.6 с', vmax: '≈ 185–200 км/ч', fuel: '≈ 6.0–9.0 л/100 км',
    dims: { L: 4660, W: 1865, H: 1665, WB: 2755, GC: 181 }, weight: '≈ 1500–1700 кг', trunk: '≈ 587 л',
    wheels: '17–19″ (235/55 R19)', fuelTank: '54 л',
    style: { color: '#e8e8e6', interior: '#181819', spokes: 5, rimColor: '#9ba1a9', grille: 'tiger', lights: 'boomerang', tail: 'bar', wheelR: 0.365 },
  },
  {
    id: 'seltos', brand: 'Kia', model: 'Seltos', gen: 'SP2 рестайлинг', years: '2024–2026',
    category: 'crossover', body: 'Компактный кроссовер, 5 дверей, 5 мест',
    engine: '1.6 MPi / 2.0 MPi / 1.6 T-GDi', power: '123 / 147–149 / 195 л.с.', torque: '151 / 179–180 / 265 Н·м',
    transmission: '6АТ / вариатор IVT / 8АТ', drive: 'Передний или полный',
    accel: '≈ 8.0–11.5 с', vmax: '≈ 180–200 км/ч', fuel: '≈ 6.5–7.8 л/100 км',
    dims: { L: 4385, W: 1800, H: 1645, WB: 2630, GC: 190 }, weight: '≈ 1300–1450 кг', trunk: '≈ 433 л',
    wheels: '16–18″ (235/45 R18)', fuelTank: '50 л',
    style: { color: '#ecebe6', interior: '#1c1c1f', spokes: 6, rimColor: '#3b3e44', grille: 'tiger', lights: 'strip', tail: 'bar', wheelR: 0.35 },
  },
  {
    id: 'prado', brand: 'Toyota', model: 'Land Cruiser Prado', gen: 'J250 (Land Cruiser 250)', years: '2024–2026',
    category: 'suv', body: 'Внедорожник, 5 дверей, 5–7 мест, рамный',
    engine: '2.8 D-4D турбодизель (1GD-FTV) / 2.4T i-FORCE MAX гибрид', power: '204 / 326 л.с.', torque: '500 / 630 Н·м',
    transmission: '8АТ', drive: 'Постоянный полный, понижающая передача, блокировка центр. дифф.',
    accel: '≈ 8.0–11.0 с', vmax: '≈ 170–175 км/ч', fuel: '≈ 8.0–10.5 л/100 км',
    dims: { L: 4925, W: 1980, H: 1935, WB: 2850, GC: 215 }, weight: '≈ 2300–2500 кг', trunk: '≈ 570–1830 л',
    wheels: '18–20″ (265/60 R20)', fuelTank: '80 л',
    note: 'В пользовательском запросе указано «Prado 300» — в каталоге это актуальный Land Cruiser Prado J250 (2024+). LC 300 — старшая модель.',
    style: { color: '#ecebe7', interior: '#2a2520', spokes: 6, rimColor: '#33363b', grille: 'boxy', lights: 'square', tail: 'split', wheelR: 0.395 },
  },
  {
    id: 'lx600', brand: 'Lexus', model: 'LX 600', gen: 'J310 (4-е поколение)', years: '2022–2026',
    category: 'suv', body: 'Полноразмерный внедорожник, 5 дверей, 5–7 мест, рамный',
    engine: '3.4 V6 twin-turbo (V35A-FTS)', power: '415 л.с.', torque: '650 Н·м',
    transmission: '10АТ (Direct Shift)', drive: 'Постоянный полный, понижающая, Torsen',
    accel: '≈ 6.9–8.0 с', vmax: '≈ 210 км/ч', fuel: '≈ 12–14 л/100 км',
    dims: { L: 5100, W: 1990, H: 1885, WB: 2850, GC: 210 }, weight: '≈ 2550–2650 кг', trunk: '≈ 1109 л (5 мест)',
    wheels: '20–22″ (265/50 R22)', fuelTank: '80 л',
    style: { color: '#16171b', interior: '#4a2f22', spokes: 10, rimColor: '#c9ccd2', grille: 'spindle', lights: 'strip', tail: 'bar', wheelR: 0.41 },
  },
  {
    id: 'rangerover', brand: 'Land Rover', model: 'Range Rover', gen: 'L460 (5-е поколение)', years: '2024–2026',
    category: 'suv', body: 'Люксовый внедорожник, 5 дверей, 5 мест (LWB — до 7)',
    engine: '3.0 I6 MHEV (P400) / 3.0 I6 дизель (D350) / 4.4 V8 twin-turbo (P530) / PHEV (P550e)', power: '400 / 350 / 530 / 550 л.с.',
    torque: '550 / 700 / 750 / 800 Н·м', transmission: '8АТ', drive: 'Постоянный полный, пневмоподвеска, подруливающая задняя ось',
    accel: '≈ 4.6–6.3 с', vmax: '≈ 225–250 км/ч', fuel: '≈ 8.0–12.5 л/100 км',
    dims: { L: 5052, W: 2047, H: 1870, WB: 2997, GC: 219 }, weight: '≈ 2500–2800 кг', trunk: '≈ 818 л',
    wheels: '21–23″ (285/40 R23)', fuelTank: '90 л',
    style: { color: '#b9a98c', interior: '#d2c3a6', spokes: 5, rimColor: '#a9aeb5', grille: 'mesh', lights: 'slim', tail: 'slim', wheelR: 0.42 },
  },
  {
    id: 'rox01', brand: 'ROX', model: '01', gen: 'EREV (последовательный гибрид)', years: '2024–2026',
    category: 'suv', body: 'Внедорожник, 5 дверей, 6–7 мест',
    engine: '1.5T (генератор, 156 л.с.) + 2 электромотора', power: '476 л.с. суммарно (204 перед. + 272 зад.)', torque: '740 Н·м',
    transmission: 'Редуктор (одноступенчатый)', drive: 'Полный (два мотора)',
    accel: '5.5 с', vmax: '≈ 180 км/ч', fuel: 'Электрозапас ≈ 235 км (WLTC), суммарный запас ≈ 1000+ км',
    dims: { L: 5295, W: 1980, H: 1869, WB: 3010, GC: 205 }, weight: '2735 кг', trunk: '≈ 300–1900 л',
    wheels: '21–22″', fuelTank: '≈ 70 л, батарея 56 кВт·ч',
    style: { color: '#7d8576', interior: '#e6e2da', spokes: 6, rimColor: '#2a2c30', grille: 'closed', lights: 'slim', tail: 'bar', wheelR: 0.405 },
  },
];

export const CAR_BY_ID = Object.fromEntries(CARS.map((c) => [c.id, c]));

export function carTitle(c) {
  return `${c.brand} ${c.model}`;
}

/** Извлекает id машины из содержимого QR: URL с ?car=<id>, «arcar:<id>» или просто id. */
export function parseCarId(text) {
  if (!text) return null;
  const m = /[?&#]car=([a-z0-9_-]+)/i.exec(text) || /^arcar:([a-z0-9_-]+)$/i.exec(text.trim());
  const id = (m ? m[1] : text.trim()).toLowerCase();
  return CAR_BY_ID[id] ? id : null;
}
