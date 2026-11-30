// Поиск скачиваемых 3D-моделей машин на Sketchfab со свободной лицензией (CC0 / CC-BY / CC-BY-SA).
// Публичный API поиска не требует токена. Результат: scripts/sketchfab-candidates.json
import fs from 'node:fs';

const QUERIES = {
  elantra: ['Hyundai Elantra 2024', 'Hyundai Elantra', 'Hyundai Avante'],
  sonata: ['Hyundai Sonata 2024', 'Hyundai Sonata 2025', 'Sonata DN8', 'Hyundai Sonata'],
  k5: ['Kia K5 2025', 'Kia K5', 'Kia Optima'],
  camry: ['Toyota Camry 2025', 'Toyota Camry XV80', 'Toyota Camry'],
  mufasa: ['Hyundai Mufasa', 'Hyundai Creta', 'Hyundai SUV'],
  tucson: ['Hyundai Tucson 2025', 'Hyundai Tucson'],
  sportage: ['Kia Sportage 2025', 'Kia Sportage', 'Kia Sportage 2023'],
  seltos: ['Kia Seltos 2024', 'Kia Seltos'],
  prado: ['Land Cruiser 250', 'Land Cruiser Prado 2024', 'Toyota Prado', 'Land Cruiser Prado 2025', 'LC250'],
  lx600: ['Lexus LX 600', 'Lexus LX600', 'Lexus LX'],
  rangerover: ['Range Rover 2023', 'Range Rover L460', 'Range Rover', 'Range Rover 2022', 'Range Rover 2024', 'Range Rover Autobiography', 'Range Rover SV'],
  rox01: ['ROX 01', 'Rox Motor', 'Polestones 01'],
};
const OK = new Set(['cc0', 'by', 'by-sa']);
const out = {};
for (const [id, qs] of Object.entries(QUERIES)) {
  const seen = new Map();
  for (const q of qs) {
    const url = `https://api.sketchfab.com/v3/search?type=models&downloadable=true&count=24&sort_by=-likeCount&q=${encodeURIComponent(q)}`;
    const r = await fetch(url);
    if (!r.ok) { console.log(`! ${id} ${q}: ${r.status}`); continue; }
    const d = await r.json();
    if (q === qs[0]) console.log(`  [${id}] ${q}: ${(d.results || []).length} results; sample license: ${JSON.stringify(d.results?.[0]?.license)}`);
    for (const m of d.results || []) {
      const lic = String(m.license?.slug || m.license?.label || m.license || '').toLowerCase().replace('cc attribution-sharealike', 'by-sa').replace('cc attribution', 'by').replace('cc0 public domain', 'cc0').replace('public domain', 'cc0');
      if (!OK.has(lic) || seen.has(m.uid)) continue;
      seen.set(m.uid, {
        uid: m.uid, name: m.name, user: m.user?.username, displayName: m.user?.displayName, license: lic,
        faces: m.faceCount, verts: m.vertexCount, likes: m.likeCount, views: m.viewCount, animated: m.animationCount,
        glbSize: m.archives?.glb?.size, gltfSize: m.archives?.gltf?.size, textures: m.archives?.glb?.textureCount,
        url: m.viewerUrl, query: q,
        thumb: (m.thumbnails?.images || []).filter((i) => i.width >= 400).sort((a, b) => a.width - b.width)[0]?.url,
      });
    }
    await new Promise((res) => setTimeout(res, 800));
  }
  out[id] = [...seen.values()];
  console.log(`\n=== ${id}: ${out[id].length}`);
  for (const m of out[id].slice(0, 15)) console.log(`  ${m.uid} | ${m.name} | ${m.license} | faces ${m.faces} | glb ${m.glbSize ? (m.glbSize / 1e6).toFixed(1) + 'MB' : '-'} | likes ${m.likes} | @${m.user}`);
}
fs.writeFileSync('scripts/sketchfab-candidates.json', JSON.stringify(out, null, 2));
