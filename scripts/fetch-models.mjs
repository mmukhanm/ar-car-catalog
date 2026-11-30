// Загрузка и оптимизация реальных 3D-моделей машин с Sketchfab (лицензии CC0 / CC-BY / CC-BY-SA).
// Нужен токен API Sketchfab в переменной SKETCHFAB_TOKEN (в GitHub Actions — секрет репозитория).
// Конфигурация: scripts/models.json  ({ id: { uid } }).
// Результат: public/models/<id>.glb (meshopt + WebP-текстуры), public/models/credits.json,
//            scripts/model-reports/<id>.json — список узлов (для привязки дверей/капота).
// Локально можно оптимизировать готовый файл: node scripts/fetch-models.mjs --local <id> <file.glb>
import fs from 'node:fs';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import draco3d from 'draco3dgltf';

const MAX_TRIS = 220_000;
const TEX = 1024;
const token = process.env.SKETCHFAB_TOKEN;
const cfg = JSON.parse(fs.readFileSync('scripts/models.json', 'utf8'));
fs.mkdirSync('public/models', { recursive: true });
fs.mkdirSync('scripts/model-reports', { recursive: true });
const credPath = 'public/models/credits.json';
const credits = fs.existsSync(credPath) ? JSON.parse(fs.readFileSync(credPath, 'utf8')) : {};
const force = process.argv.includes('--force');

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder, 'draco3d.decoder': await draco3d.createDecoderModule() });

function tris(doc) {
  let t = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const idx = p.getIndices();
    const pos = p.getAttribute('POSITION');
    t += (idx ? idx.getCount() : pos ? pos.getCount() : 0) / 3;
  }
  return Math.round(t);
}

export async function optimize(id, buf, opts = {}) {
  const doc = await io.readBinary(new Uint8Array(buf));
  const before = tris(doc);
  // Отчёт по узлам
  const nodes = doc.getRoot().listNodes().map((n) => ({ name: n.getName(), mesh: n.getMesh()?.getName() || null, mats: n.getMesh()?.listPrimitives().map((p) => p.getMaterial()?.getName()), children: n.listChildren().length }));
  fs.writeFileSync(`scripts/model-reports/${id}.json`, JSON.stringify({ tris: before, nodes }, null, 1));
  // материалы не объединяем: их имена нужны, чтобы раскрасить «глиняные» модели и найти краску кузова
  // «Треугольный суп» (вершины не общие, плоские нормали) не упрощается: убираем нормали, сшиваем, потом пересчитываем
  if (opts.reweld) for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('NORMAL', null);
  await doc.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }), prune(), weld(), resample());
  const ratio = Math.min(1, MAX_TRIS / Math.max(1, tris(doc)));
  if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: opts.reweld ? 0.02 : 0.01 }));
  // нормали без «плоской» заливки досчитываются в браузере (toCreasedNormals)
  for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === 'KHR_draco_mesh_compression') ext.dispose();
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [TEX, TEX], quality: 82 }),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const out = await io.writeBinary(doc);
  fs.writeFileSync(`public/models/${id}.glb`, out);
  console.log(`✓ ${id}: ${before} → ${tris(doc)} треуг., ${(buf.byteLength / 1e6).toFixed(1)} → ${(out.byteLength / 1e6).toFixed(1)} МБ`);
}

async function api(path, auth) {
  const r = await fetch(`https://api.sketchfab.com/v3${path}`, { headers: auth ? { Authorization: `Token ${token}` } : {} });
  if (!r.ok) throw new Error(`${r.status} ${path} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

function writeIndex() {
  const idx = {};
  for (const [id, c] of Object.entries(cfg)) {
    if (!fs.existsSync(`public/models/${id}.glb`)) continue;
    const { uid, rev, note, ...rest } = c;
    idx[id] = { file: `models/${id}.glb`, v: (credits[id]?.uid || '').slice(0, 6) + '-' + (credits[id]?.rev || 0), rotY: 0, ...rest };
    if (credits[id] && note) credits[id].note = note;
  }
  fs.writeFileSync('public/models/index.json', JSON.stringify(idx, null, 1));
  fs.writeFileSync(credPath, JSON.stringify(credits, null, 2));
}
if (process.argv[2] === '--local') {
  await optimize(process.argv[3], fs.readFileSync(process.argv[4]), cfg[process.argv[3]] || {});
  writeIndex();
  process.exit(0);
}
if (process.argv[2] === '--index') { writeIndex(); process.exit(0); }
if (!token) {
  console.error('Нет SKETCHFAB_TOKEN — пропускаю загрузку моделей.');
  writeIndex();
  process.exit(0);
}
for (const [id, c] of Object.entries(cfg)) {
  if (!c.uid) continue;
  if (!force && credits[id]?.uid === c.uid && (credits[id]?.rev || 0) === (c.rev || 0) && fs.existsSync(`public/models/${id}.glb`)) { console.log(`= ${id}: уже есть`); continue; }
  try {
    const meta = await api(`/models/${c.uid}`);
    const lic = meta.license?.label || meta.license?.slug || '';
    if (!/^CC Attribution$|^CC Attribution-ShareAlike$|CC0|Public Domain/i.test(lic)) throw new Error(`лицензия не подходит: ${lic}`);
    const dl = await api(`/models/${c.uid}/download`, true);
    const src = dl.glb?.url;
    if (!src) throw new Error('нет GLB-архива');
    const r = await fetch(src);
    if (!r.ok) throw new Error(`скачивание ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    await optimize(id, buf, c);
    credits[id] = { uid: c.uid, title: meta.name, author: meta.user?.displayName || meta.user?.username, authorUrl: meta.user?.profileUrl, license: lic, licenseUrl: meta.license?.url, source: meta.viewerUrl, rev: c.rev || 0, ...(c.note ? { note: c.note } : {}) };
    fs.writeFileSync(credPath, JSON.stringify(credits, null, 2));
  } catch (e) {
    console.log(`✗ ${id}: ${e.message}`);
  }
}

writeIndex();
