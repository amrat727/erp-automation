// 13 Dec 2026 (WRITE, DMC, user said "Yes, fix them"): 1-2 FREE-LICENCE photos (Wikimedia Commons, generic, never the real park's
// photos or logos - same rule as upload-photos.mjs) on each of the 100 Capital Leisure theme park products (supplier 406, ids 117-216).
// Photos are fetched at 1600 px, uploaded once (url cached in photos/uploads.json) and credited in photos/CREDITS.md.
// Re-runnable: a product's images are replaced, not added twice.
// Run:  SESSION_FILE=playwright/.auth/session.json node scripts/seed/seed-capital-leisure-images.mjs [onlyId]
import fs from 'fs';
import { api, BASE } from './seed-lib.mjs';
const P = 'data/real-company/photos', FIN = P + '/final'; fs.mkdirSync(FIN, { recursive: true });
const cand = JSON.parse(fs.readFileSync(P + '/candidates.json', 'utf-8'));
const UPL = P + '/uploads.json', uploads = JSON.parse(fs.readFileSync(UPL, 'utf-8'));
const TOKEN = String(JSON.parse(fs.readFileSync(process.env.SESSION_FILE || 'playwright/.auth/session.json', 'utf-8')).token).replace(/^"|"$/g, '');
const UA = { 'User-Agent': 'erp-seed-script/1.0' };
const ONLY = Number(process.argv[2]) || null;

// first match wins: [name pattern, photos]
const MAP = [
  [/Roof Walk/, ['coaster_4', 'coaster_6']], [/Ski Dubai/, ['snow_3']],
  [/Lost Chambers/, ['a2_2', 'slide_3']], [/Dolphin/, ['slide_3', 'j2_5']], [/SeaWorld/, ['a2_1', 'a2_2']],
  [/Yas Waterworld/, ['a3_2', 'a3_6']], [/Aquaventure/, ['slide_3', 'j2_1']], [/Wild Wadi/, ['a3_6', 'a3_4']], [/Laguna/, ['j2_5', 'a3_2']],
  [/Pearls Kingdom/, ['a3_4', 'j2_1']], [/Ice Land/, ['a3_2', 'slide_3']], [/LEGOLAND Water Park/, ['a3_4', 'slide_3']],
  [/Miracle Garden/, ['flowers_5', 'flowers_6']], [/Dinosaur/, ['dino_4', 'fair_5']], [/Garden Glow/, ['fair_5', 'lights_1']],
  [/Global Village/, ['fair_4', 'fair_2']], [/Green Planet/, ['jungle_1', 'jungle_6']], [/Safari Park/, ['zoo_1', 'zoo_6']],
  [/CLYMB.*Climbing Wall/, ['climb_1', 'climb_5']], [/CLYMB.*Skydiving \(/, ['tunnel_5']], [/CLYMB/, ['tunnel_5', 'climb_1']],
  [/VR Park/, ['vr_2', 'vr_1']], [/KidZania/, ['arcade_3', 'park_4']], [/Fun Works|Play DXB/, ['arcade_2', 'vr_2']], [/Adventureland/, ['arcade_2', 'park_1']],
  [/Island of Legends/, ['park_1', 'coaster_1']], [/Both Parks/, ['park_1', 'a3_2']],
  [/Ferrari World \+ Warner|Yas Island Theme Parks/, ['coaster_4', 'park_1']], [/Waterworld \+ SeaWorld/, ['a3_2', 'a2_1']],
  [/Ferrari World/, ['coaster_4', 'coaster_6']], [/Warner Bros/, ['park_1', 'park_4']],
  [/IMG Worlds \+ Motiongate/, ['park_6', 'park_5']], [/IMG Worlds/, ['park_6', 'coaster_1']], [/Motiongate/, ['park_5', 'coaster_5']],
  [/LEGOLAND/, ['park_4', 'park_5']], [/Real Madrid/, ['coaster_1', 'park_6']], [/Dubai Parks and Resorts/, ['park_5', 'park_4']],
];
const info = k => { const i = k.lastIndexOf('_'); const c = cand[k.slice(0, i)]?.find(x => x.n === +k.slice(i + 1)); if (!c) throw new Error('no candidate ' + k); return c; };

async function url(k) {
  if (uploads[k]) return uploads[k].url;
  const c = info(k), file = `${FIN}/${k}.jpg`;
  if (!fs.existsSync(file)) {
    const q = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=1600&titles=${encodeURIComponent('File:' + c.title)}`;
    let r;
    for (let t = 0; t < 6; t++) {
      await new Promise(z => setTimeout(z, 2500 + t * 5000));
      const a = await fetch(q, { headers: UA }); if (!a.ok) continue;
      const i = Object.values((await a.json()).query.pages)[0].imageinfo[0];
      r = await fetch(i.thumburl || i.url, { headers: UA }); if (r.ok) break;
    }
    if (!r?.ok) throw new Error('download ' + k + ' ' + r?.status);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  const fd = new FormData(); fd.append('file', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), `${k}.jpg`);
  const r = await fetch(`${BASE}/supplier/suppliers/406/images/upload`, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: fd });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.url) throw new Error('upload ' + k + ' ' + r.status);
  uploads[k] = { url: j.url, title: c.title, creator: c.creator, license: c.license, page: c.page };
  fs.writeFileSync(UPL, JSON.stringify(uploads, null, 2));
  fs.appendFileSync(P + '/CREDITS.md', `\n- ${k}: "${c.title}" by ${c.creator || 'unknown'}, ${c.license}, ${c.page} (Capital Leisure theme parks, 13 Dec 2026)`);
  console.log('uploaded', k);
  return j.url;
}
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let ok = 0, bad = 0;
for (let id = 117; id <= 216; id++) {
  if (ONLY && id !== ONLY) continue;
  const p = (await api('GET', `/suppliers/products/${id}`)).json;
  if (p?.supplierId !== 406) { console.log('skip', id); continue; }
  const keys = MAP.find(([re]) => re.test(p.serviceName))?.[1];
  if (!keys) { console.log('   !! no photo mapping', id, p.serviceName); bad++; continue; }
  const urls = []; for (const k of keys) urls.push(await url(k));
  if (JSON.stringify((p.images || []).map(i => i.url)) === JSON.stringify(urls)) continue;
  const images = urls.map((u, i) => ({ id: null, url: u, fileName: `${slug(p.serviceName)}-${i + 1}.jpg`, isPrimary: i === 0, sortOrder: i + 1 }));
  const r = await api('PUT', `/suppliers/products/${id}`, { ...p, images });
  r.ok ? ok++ : (bad++, console.log('   !! failed', id, p.serviceName));
}
console.log(`images set on ${ok}, problems ${bad}`);
