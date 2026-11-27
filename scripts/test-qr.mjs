// Проверка: все QR-коды (отдельные PNG и вырезанные из постера) распознаются jsQR и ведут на нужную машину.
import fs from 'node:fs';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { CARS, CATEGORIES, parseCarId } from '../src/data/cars.js';

let fail = 0;
const decode = (png, x = 0, y = 0, w = png.width, h = png.height) => {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w * 4; i++) buf[j * w * 4 + i] = png.data[((y + j) * png.width + x) * 4 + i];
  return jsQR(buf, w, h)?.data;
};
for (const c of CARS) {
  const txt = decode(PNG.sync.read(fs.readFileSync(`poster/qr/${c.id}.png`)));
  const ok = parseCarId(txt) === c.id;
  if (!ok) fail++;
  console.log(`${ok ? '✓' : '✗'} qr/${c.id}.png -> ${txt}`);
}
// Постер: та же сетка, что в src/poster.js
const P = PNG.sync.read(fs.readFileSync('poster/ar-car-catalog-poster.png'));
const margin = 110, gap = 40, cw = (2480 - margin * 2 - gap * 3) / 4, ch = 800;
let y = 560;
for (const cat of CATEGORIES) {
  y += 90;
  CARS.filter((c) => c.category === cat.id).forEach((c, i) => {
    const x = Math.round(margin + i * (cw + gap) + (cw - 310) / 2 - 20);
    const txt = decode(P, x, y + 438, 350, 350);
    const ok = parseCarId(txt) === c.id;
    if (!ok) fail++;
    console.log(`${ok ? '✓' : '✗'} постер[${c.id}] -> ${txt}`);
  });
  y += ch + 30;
}
console.log(fail ? `ОШИБОК: ${fail}` : 'Все QR распознаны.');
process.exit(fail ? 1 : 0);
