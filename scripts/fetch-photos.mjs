// Скачивает свежие фото машин с Wikimedia Commons (свободные лицензии) в public/photos/
// и сохраняет атрибуцию (автор, лицензия, ссылка) в public/photos/credits.json.
// Источник фото — главное изображение статьи Википедии о модели (обычно актуальное поколение).
// Запуск: node scripts/fetch-photos.mjs   (нужен доступ в интернет; в репозитории запускается в GitHub Actions)
import fs from 'node:fs';

const UA = { 'User-Agent': 'ar-car-catalog-build/1.0 (static site build script)' };
// id -> статья en.wikipedia (или явный файл Commons, если указан file)
const LIST = {
  elantra: { article: 'Hyundai Elantra' },
  sonata: { article: 'Hyundai Sonata' },
  k5: { article: 'Kia K5' },
  camry: { article: 'Toyota Camry (XV80)' },
  mufasa: { article: 'Hyundai Mufasa' },
  tucson: { article: 'Hyundai Tucson' },
  sportage: { article: 'Kia Sportage' },
  seltos: { article: 'Kia Seltos' },
  prado: { article: 'Toyota Land Cruiser Prado' },
  lx600: { article: 'Lexus LX' },
  rangerover: { article: 'Range Rover (L460)' },
  rox01: { article: 'Rox 01' },
};
const override = fs.existsSync('scripts/photo-overrides.json') ? JSON.parse(fs.readFileSync('scripts/photo-overrides.json', 'utf8')) : {};

const strip = (s) => (s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
async function j(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

fs.mkdirSync('public/photos', { recursive: true });
const credits = {};
for (const [id, src] of Object.entries(LIST)) {
  try {
    let file = override[id] || src.file;
    if (!file) {
      const q = await j(`https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=name&titles=${encodeURIComponent(src.article)}`);
      const page = Object.values(q.query.pages)[0];
      file = page.pageimage;
    }
    if (!file) throw new Error('нет изображения в статье');
    const info = await j(`https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1280&titles=${encodeURIComponent('File:' + file.replace(/^File:/, ''))}`);
    const ii = Object.values(info.query.pages)[0].imageinfo?.[0];
    if (!ii) throw new Error(`файл ${file} не найден на Commons (возможно, несвободный)`);
    const m = ii.extmetadata || {};
    const lic = strip(m.LicenseShortName?.value);
    if (!/CC|Public domain|PD|CC0/i.test(lic)) throw new Error(`лицензия не свободная: ${lic}`);
    const img = await fetch(ii.thumburl || ii.url, { headers: UA });
    if (!img.ok) throw new Error(`скачивание ${img.status}`);
    fs.writeFileSync(`public/photos/${id}.jpg`, Buffer.from(await img.arrayBuffer()));
    credits[id] = {
      file: file.replace(/^File:/, ''),
      title: strip(m.ObjectName?.value) || file,
      author: strip(m.Artist?.value) || 'неизвестен',
      license: lic,
      licenseUrl: strip(m.LicenseUrl?.value),
      source: ii.descriptionurl,
      description: strip(m.ImageDescription?.value).slice(0, 200),
    };
    console.log(`✓ ${id}: ${file} — ${credits[id].author} (${lic})`);
  } catch (e) {
    console.log(`✗ ${id}: ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 300));
}
fs.writeFileSync('public/photos/credits.json', JSON.stringify(credits, null, 2));
console.log(`Готово: ${Object.keys(credits).length}/${Object.keys(LIST).length}`);
