// Скачивает превью кандидатов (для ручного выбора моделей) в thumbs/<id>/<uid>.jpg
import fs from 'node:fs';
const c = JSON.parse(fs.readFileSync('scripts/sketchfab-candidates.json', 'utf8'));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(c);
for (const id of ids) {
  fs.mkdirSync(`thumbs/${id}`, { recursive: true });
  for (const m of (c[id] || []).filter((m) => m.faces > 30000).slice(0, 16)) {
    if (!m.thumb) continue;
    const r = await fetch(m.thumb);
    if (r.ok) fs.writeFileSync(`thumbs/${id}/${m.uid}.jpg`, Buffer.from(await r.arrayBuffer()));
  }
  console.log(id, fs.readdirSync(`thumbs/${id}`).length);
}
