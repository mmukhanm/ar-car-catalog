// Экспорт постера в PNG через headless Chrome.
// Использование: npm run build && npm run poster -- [BASE_URL] [CHROME_PATH]
// BASE_URL — адрес, куда задеплоено приложение (на него будут вести QR-коды).
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import QRCode from 'qrcode';
import fs from 'node:fs';
import { CARS } from '../src/data/cars.js';

const base = process.argv[2] || process.env.QR_BASE || 'https://mmukhanm.github.io/ar-car-catalog/';
const chrome = process.argv[3] || process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
const server = await preview({ preview: { port: 4174, strictPort: false } });
const url = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__makePosterDataURL);
  const dataUrl = await page.evaluate((b) => window.__makePosterDataURL(b), base);
  fs.mkdirSync('poster', { recursive: true });
  fs.writeFileSync('poster/ar-car-catalog-poster.png', Buffer.from(dataUrl.split(',')[1], 'base64'));
  fs.mkdirSync('poster/qr', { recursive: true });
  for (const c of CARS) {
    const u = new URL(base);
    u.searchParams.set('car', c.id);
    await QRCode.toFile(`poster/qr/${c.id}.png`, u.toString(), { margin: 2, width: 800, errorCorrectionLevel: 'M' });
  }
  console.log(`OK: poster/ar-car-catalog-poster.png + poster/qr/*.png  (QR -> ${base}?car=<id>)`);
} finally {
  await browser.close();
  server.httpServer.close();
}
