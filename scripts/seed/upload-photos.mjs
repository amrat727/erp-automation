// 8 Dec 2026 (WRITE, NEW company only): upload the hand-picked free-licence photos (Wikimedia Commons, see photos/candidates.json)
// to the hotel galleries (supplier Content > images, first = profile picture) and to every room / service product (2 photos each).
// Each photo is fetched at 1600 px wide, uploaded once (url cached in photos/uploads.json) and credited in photos/CREDITS.md
// and, for hotel galleries, in the image caption. Re-runnable: images are replaced, not added twice.
import fs from 'fs';
import { api, BASE, items, registry } from './seed-lib.mjs';
const P = 'data/real-company/photos', FIN = P + '/final'; fs.mkdirSync(FIN, { recursive: true });
const cand = JSON.parse(fs.readFileSync(P + '/candidates.json', 'utf-8'));
const UPL = P + '/uploads.json', uploads = fs.existsSync(UPL) ? JSON.parse(fs.readFileSync(UPL, 'utf-8')) : {};
const TOKEN = String(JSON.parse(fs.readFileSync('playwright/.auth/new-session.json', 'utf-8')).token).replace(/^"|"$/g, '');
const UA = { 'User-Agent': 'erp-seed-script/1.0' };

const HOTEL = {
  'w-abu-dhabi': ['w1_2', 'w2_1', 'w3_3', 'w4_3'], 'emirates-palace': ['e1_1', 'e2_1', 'e3_1', 'e4_1'], 'jumeirah-saadiyat': ['j1_6', 'j2_1', 'j4_1', 'j2_3'],
  'atlantis-palm': ['a1_5', 'a2_2', 'a3_2', 'a4_5'], 'address-downtown': ['d1_4', 'd2_2', 'd3_2', 'd4_4'], 'rove-downtown': ['d3_3', 'r3_3', 'k_3', 'w3_1'],
};
const PRODUCT = {
  'w-abu-dhabi': { 'Wonderful Room': ['k_4', 'b_2'], 'Spectacular Room': ['k_5', 'b_1'], 'Marvelous Suite': ['s_1', 'v_1'], 'WOW Suite': ['s_4', 'v_2'] },
  'emirates-palace': { 'Deluxe Room Garden View': ['k_6', 'b_2'], 'Deluxe Room Sea View': ['v_1', 'b_1'], 'One Bedroom Suite Sea View': ['s_2', 'v_4'] },
  'jumeirah-saadiyat': { 'Deluxe Room Garden View': ['t_1', 'b_2'], 'Deluxe Room Sea View': ['v_2', 'b_1'], 'Family Suite': ['s_5', 't_3'] },
  'atlantis-palm': { 'Deluxe Room Palm View': ['k_4', 'b_1'], 'Deluxe Room Ocean View': ['v_4', 'b_2'], 'Imperial Club King Room Ocean View': ['s_1', 'v_2'] },
  'address-downtown': { 'Deluxe Room City View': ['k_5', 'b_2'], 'Deluxe Room Burj Khalifa View': ['v_1', 'b_1'], 'Fountain View Suite': ['s_4', 's_1'] },
  'rove-downtown': { 'Rover Room': ['k_3', 't_4'], 'Rover Room Burj Khalifa View': ['t_4', 'k_3'] },
  'desert-falcon': { 'DXB Airport to Dubai Hotel - Private Sedan': ['sedan2_4', 'arrivals_6'], 'DXB Airport to Dubai Hotel - Private Van': ['van3_1', 'arrivals_6'],
    'AUH Airport to Abu Dhabi Hotel - Private Sedan': ['sedan2_4', 'arrivals_2'], 'Dubai Hotel to Abu Dhabi Hotel - Private Sedan': ['sedan2_4', 'road_6'],
    'DXB Airport to Downtown / Marina Hotels - Seat in Coach': ['coach_3', 'arrivals_6'], 'Full Day Car with Driver (10 hours) - Dubai': ['sedan3_5', 'marina_4'] },
  'arabian-dunes': { 'Abu Dhabi City Tour with Sheikh Zayed Grand Mosque - Full Day': ['mosque_1', 'citybus_3'], 'Dhow Cruise Dinner - Dubai Marina': ['dhow_3', 'dhow_4'],
    'Dubai City Tour - Half Day': ['citybus_3', 'marina_4'], 'Evening Desert Safari with BBQ Dinner': ['safari_1', 'bbq_1'], 'Morning Desert Safari with Dune Bashing': ['camel_3', 'road_1'] },
  'capital-leisure': { 'Burj Khalifa At the Top - Levels 124 & 125 (Non-prime hours)': ['deck_1', 'marina_4'], 'Ferrari World Abu Dhabi - 1 Day General Admission': ['coaster_4', 'park_1'],
    'Louvre Abu Dhabi - General Admission': ['gallery_6', 'gallery_5'], 'Warner Bros. World Abu Dhabi - 1 Day General Admission': ['park_1', 'coaster_5'] },
  'gulf-gateway-visa': { 'UAE Tourist Visa - 30 Days Single Entry': ['passport_2', 'passport_3'], 'UAE Tourist Visa - 30 Days Multiple Entry': ['passport_3', 'passport_2'], 'UAE Tourist Visa - 60 Days Single Entry': ['passport_2', 'passport_3'] },
};
const info = k => { const [slot, n] = [k.slice(0, k.lastIndexOf('_')), +k.slice(k.lastIndexOf('_') + 1)]; const c = cand[slot]?.find(x => x.n === n); if (!c) throw new Error('no candidate ' + k); return c; };
const credit = c => `Photo: ${c.creator || 'unknown'} / Wikimedia Commons / ${c.license}`;

async function url(k) {
  if (uploads[k]) return uploads[k].url;
  const c = info(k), file = `${FIN}/${k}.jpg`;
  if (!fs.existsSync(file)) {
    const q = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=1600&titles=${encodeURIComponent('File:' + c.title)}`;
    // Wikimedia answers "too many requests" when asked quickly: wait and retry
    let i, r;
    for (let t = 0; t < 6; t++) {
      await new Promise(z => setTimeout(z, 2500 + t * 5000));
      const a = await fetch(q, { headers: UA }); if (!a.ok) continue;
      i = Object.values((await a.json()).query.pages)[0].imageinfo[0];
      r = await fetch(i.thumburl || i.url, { headers: UA }); if (r.ok) break;
    }
    if (!r?.ok) throw new Error('download ' + k + ' ' + r?.status);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  const fd = new FormData(); fd.append('file', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), `${k}.jpg`);
  const r = await fetch(`${BASE}/supplier/suppliers/${registry.supplier['w-abu-dhabi']}/images/upload`, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: fd });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.url) throw new Error('upload ' + k + ' ' + r.status);
  uploads[k] = { url: j.url, title: c.title, creator: c.creator, license: c.license, page: c.page };
  fs.writeFileSync(UPL, JSON.stringify(uploads, null, 2));
  console.log('uploaded', k, (fs.statSync(file).size / 1e3).toFixed(0) + 'KB');
  return j.url;
}

for (const [key, ks] of Object.entries(HOTEL)) {
  const sid = registry.supplier[key];
  const imgs = []; for (const [i, k] of ks.entries()) imgs.push({ url: await url(k), fileName: `${key}-${i + 1}.jpg`, caption: credit(info(k)), isDefault: i === 0, sortOrder: i + 1 });
  const cont = (await api('GET', `/suppliers/${sid}/content`)).json;
  await api('PUT', `/suppliers/${sid}/content`, { ...cont, images: imgs });
  const det = (await api('GET', `/suppliers/${sid}`)).json;
  if (det.profileImageUrl !== imgs[0].url) await api('PUT', `/suppliers/${sid}`, { ...det, profileImageUrl: imgs[0].url });
}
for (const [key, prods] of Object.entries(PRODUCT)) {
  const sid = registry.supplier[key];
  const list = items((await api('GET', `/suppliers/${sid}/products`)).json);
  if (!HOTEL[key]) { const det = (await api('GET', `/suppliers/${sid}`)).json; const first = await url(Object.values(prods)[0][0]); if (det.profileImageUrl !== first) await api('PUT', `/suppliers/${sid}`, { ...det, profileImageUrl: first }); }
  for (const [name, ks] of Object.entries(prods)) {
    const p = list.find(x => x.serviceName === name); if (!p) { console.log('!! no product', name); continue; }
    const d = (await api('GET', `/suppliers/products/${p.id}`)).json;
    const imgs = []; for (const [i, k] of ks.entries()) imgs.push({ url: await url(k), fileName: `${name.replace(/[^\w]+/g, '-').toLowerCase()}-${i + 1}.jpg`, isPrimary: i === 0, sortOrder: i + 1 });
    await api('PUT', `/suppliers/products/${p.id}`, { ...d, images: imgs });
  }
}
fs.writeFileSync(P + '/CREDITS.md', '# Photo credits (DMC demo company)\n\nAll photos are from Wikimedia Commons under a free licence; none shows the real hotels.\n\n| Key | Photo | Author | Licence | Source |\n|---|---|---|---|---|\n' +
  Object.entries(uploads).map(([k, u]) => `| ${k} | ${u.title} | ${u.creator} | ${u.license} | ${u.page} |`).join('\n') + '\n');
console.log('photos uploaded', Object.keys(uploads).length);
