// 8 Dec 2026: pick FREE-LICENCE (CC0 / public domain) stock photos from Openverse for the DMC hotels, rooms and services.
// Source: Wikimedia Commons (Openverse timed out). Licence must be CC0 / public domain / CC BY / CC BY-SA; the credit is kept and shown in the caption.
// User: "don't upload real, take free licence photo and upload it" -> generic stock only (StockSnap first, then Rawpixel), never the real hotel's photos.
// Writes data/real-company/photos/credits.json (slot -> photo, creator, licence, source page) and downloads the originals to photos/raw/.
import fs from 'fs';
const DIR = 'data/real-company/photos', RAW = DIR + '/commons';
fs.mkdirSync(RAW, { recursive: true });
const UA = { 'User-Agent': 'erp-seed-script/1.0' };
const BAD = /\b(19\d\d|18\d\d|vintage|historic|president|secretary|war|soldier|portrait|woman|man|girl|boy|people|wedding|logo|sign|brand|hilton|marriott|hyatt|sheraton|ritz|four seasons|kempinski|jumeirah|atlantis|emirates palace|rove|address|w hotel|lisboa|peninsula)\b/i;

// slot key -> [search query, how many photos]
const H = (k, qs) => qs.map((q, i) => [`hotel:${k}:${i + 1}`, q]);
const SLOTS = [
  ...H('w-abu-dhabi', ['modern hotel night lights', 'rooftop pool night', 'cocktail bar', 'yacht marina']),
  ...H('emirates-palace', ['palace architecture dome', 'chandelier lobby', 'private beach resort', 'fine dining table']),
  ...H('jumeirah-saadiyat', ['white sand beach resort', 'resort pool palm trees', 'beach sunset sea', 'spa massage stones']),
  ...H('atlantis-palm', ['ocean resort aerial', 'aquarium fish', 'water slide', 'infinity pool sea']),
  ...H('address-downtown', ['skyscraper city night', 'hotel lobby modern', 'rooftop pool city', 'city skyline dusk']),
  ...H('rove-downtown', ['colorful hotel room', 'coffee shop interior', 'gym treadmill', 'city street evening']),
  ['room:bed', 'hotel bedroom'], ['room:king', 'king bed hotel room'], ['room:twin', 'twin beds room'], ['room:suite', 'hotel suite living room'],
  ['room:sea', 'bedroom sea view balcony'], ['room:bath', 'luxury bathroom bathtub'], ['room:family', 'family room bunk beds'], ['room:city', 'bedroom city view window'],
  ['svc:sedan', 'black sedan car'], ['svc:van', 'white van'], ['svc:coach', 'coach bus'], ['svc:airport', 'airport terminal'], ['svc:chauffeur', 'luxury car interior'], ['svc:highway', 'desert highway road'],
  ['svc:safari', 'desert safari'], ['svc:dunes', 'sand dunes 4x4'], ['svc:camel', 'camel desert'], ['svc:bbq', 'barbecue dinner night'],
  ['svc:mosque', 'white mosque'], ['svc:citytour', 'city tour bus'], ['svc:dhow', 'wooden boat dinner cruise'], ['svc:marina', 'marina night boats'],
  ['svc:coaster', 'roller coaster'], ['svc:themepark', 'theme park'], ['svc:museum', 'art museum gallery'], ['svc:tower', 'observation deck city view'],
  ['svc:passport', 'passport travel documents'], ['svc:visa', 'passport stamp'],
];
const cache = {}, used = new Set(), out = {};
const OK = /^(cc0|public domain|pd|cc by(-sa)? [0-9.]+)$/i;
async function search(q) {
  if (cache[q]) return cache[q];
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=40&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|Artist|ObjectName&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap');
  for (let t = 0; t < 3; t++) {
    const r = await fetch(u, { headers: UA });
    if (r.ok) { const j = await r.json(); return (cache[q] = Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index)); }
    await new Promise(r => setTimeout(r, 3000));
  }
  return (cache[q] = []);
}
const strip = h => String(h || '').replace(/<[^>]+>/g, '').replace(/s+/g, ' ').trim();
for (const [slot, q] of SLOTS) {
  if (process.argv[2] && !slot.startsWith(process.argv[2])) continue;
  const pick = (await search(q)).find(p => { const i = p.imageinfo?.[0]; const lic = strip(i?.extmetadata?.LicenseShortName?.value);
    return i && !used.has(p.pageid) && OK.test(lic) && !BAD.test(p.title) && i.width >= 1200 && i.width > i.height * 1.2 && /.(jpe?g)$/i.test(p.title); });
  if (!pick) { console.log('NO PHOTO for', slot, q); continue; }
  used.add(pick.pageid);
  const i = pick.imageinfo[0], file = RAW + '/' + slot.replace(/:/g, '_') + '.jpg';
  const r = await fetch(i.thumburl || i.url, { headers: UA });
  if (!r.ok) { console.log('download failed', r.status, slot); continue; }
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  const lic = strip(i.extmetadata.LicenseShortName.value), by = strip(i.extmetadata.Artist?.value).slice(0, 80);
  out[slot] = { query: q, file, title: pick.title.replace(/^File:/, ''), creator: by, license: lic, source: 'Wikimedia Commons', page: i.descriptionurl };
  console.log(slot.padEnd(28), lic.padEnd(14), (fs.statSync(file).size / 1e3).toFixed(0) + 'KB', pick.title.slice(5, 70));
  await new Promise(r => setTimeout(r, 400));
}
const credits = DIR + '/credits.json', prev = fs.existsSync(credits) && process.argv[2] ? JSON.parse(fs.readFileSync(credits, 'utf-8')) : {};
fs.writeFileSync(credits, JSON.stringify({ ...prev, ...out }, null, 2));
console.log('picked', Object.keys(out).length);
