// 8 Dec 2026: list up to 6 free-licence (CC0 / PD / CC BY / CC BY-SA) Wikimedia Commons photos per slot and save small thumbnails,
// so a person (or Claude) can choose by eye. Writes data/real-company/photos/candidates/<slot>_<n>.jpg and candidates.json.
// The chosen ones are then fetched at 1600 px by upload-photos.mjs.
import fs from 'fs';
const DIR = 'data/real-company/photos/candidates'; fs.mkdirSync(DIR, { recursive: true });
const UA = { 'User-Agent': 'erp-seed-script/1.0' };
const OK = /^(cc0|public domain|pd|cc by(-sa)? [0-9.]+)$/i;
// our own hotels' brand names (never use photos of the real hotels) and things that do not suit a travel catalogue
const BAD = /(jumeirah|atlantis|emirates palace|w abu dhabi|yas|address downtown|rove|burj|ferrari|warner|louvre|logo|portrait|selfie|protest|accident|museum of|map)/i;
const SLOTS = {
  'w1': 'hotel facade illuminated night', 'w2': 'rooftop swimming pool hotel', 'w3': 'cocktail bar interior', 'w4': 'yacht marina sunset',
  'e1': 'palace hotel facade', 'e2': 'hotel lobby chandelier', 'e3': 'beach sun loungers resort', 'e4': 'restaurant table setting elegant',
  'j1': 'beach resort tropical', 'j2': 'resort swimming pool palm trees', 'j3': 'beach sunset sea', 'j4': 'spa treatment room',
  'a1': 'resort aerial view sea', 'a2': 'aquarium tunnel', 'a3': 'water park slide', 'a4': 'infinity pool sea view',
  'd1': 'skyscraper hotel night', 'd2': 'modern hotel lobby', 'd3': 'rooftop pool city skyline', 'd4': 'city skyline dusk',
  'r1': 'modern hotel room', 'r2': 'cafe interior modern', 'r3': 'hotel gym', 'r4': 'modern hotel building exterior',
  'k': 'hotel room king bed', 't': 'hotel room twin beds', 's': 'hotel suite living room', 'v': 'hotel room sea view', 'b': 'hotel bathroom marble', 'f': 'family hotel room',
  'sedan': 'black sedan car', 'van': 'minivan passenger', 'coach': 'coach bus', 'arrivals': 'airport arrivals hall', 'driver': 'chauffeur car', 'road': 'desert highway',
  'safari': 'desert safari 4x4 dunes', 'camel': 'camel ride desert', 'bbq': 'desert camp dinner', 'mosque': 'white marble mosque domes', 'citybus': 'sightseeing bus', 'dhow': 'dhow boat',
  'marina': 'marina night skyscrapers', 'coaster': 'roller coaster', 'park': 'amusement park', 'gallery': 'art museum interior', 'deck': 'observation deck skyline', 'passport': 'passport',
  'sedan2': 'Toyota Camry', 'van2': 'Toyota HiAce', 'van3': 'Mercedes-Benz V-Class', 'sedan3': 'Mercedes-Benz E-Class W213',
  // 13 Dec 2026: theme park products of Capital Leisure Tickets
  'snow': 'indoor ski slope', 'flowers': 'flower garden', 'lights': 'light festival lanterns night', 'fair': 'night market lights',
  'vr': 'virtual reality headset', 'arcade': 'amusement arcade', 'zoo': 'giraffe', 'jungle': 'tropical greenhouse plants',
  'climb': 'indoor climbing wall', 'tunnel': 'indoor skydiving wind tunnel', 'dino': 'dinosaur model park', 'slide': 'water park',
  'kids': 'children playground', 'zipline': 'zip line',
};
const out = {};
for (const [slot, q] of Object.entries(SLOTS)) {
  if (process.argv[2] && !process.argv[2].split(',').includes(slot)) continue;
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=50&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=320&iiextmetadatafilter=LicenseShortName|Artist&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap');
  let pages = [];
  for (let t = 0; t < 3 && !pages.length; t++) { const r = await fetch(u, { headers: UA }); if (r.ok) pages = Object.values((await r.json()).query?.pages || {}).sort((a, b) => a.index - b.index); else await new Promise(r => setTimeout(r, 3000)); }
  const strip = h => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const c = pages.filter(p => { const i = p.imageinfo?.[0]; return i && OK.test(strip(i.extmetadata?.LicenseShortName?.value)) && !BAD.test(p.title) && /\.jpe?g$/i.test(p.title) && i.width >= 1400 && i.width > i.height * 1.2; }).slice(0, 6);
  out[slot] = [];
  for (const [n, p] of c.entries()) {
    const i = p.imageinfo[0]; const f = `${DIR}/${slot}_${n + 1}.jpg`;
    const r = await fetch(i.thumburl, { headers: UA }); if (!r.ok) continue;
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    out[slot].push({ n: n + 1, file: f, title: p.title.replace(/^File:/, ''), license: strip(i.extmetadata.LicenseShortName.value), creator: strip(i.extmetadata.Artist?.value).slice(0, 80), page: i.descriptionurl, original: i.url, width: i.width, height: i.height });
  }
  console.log(slot.padEnd(9), out[slot].length, q);
}
const J = 'data/real-company/photos/candidates.json', prev = fs.existsSync(J) ? JSON.parse(fs.readFileSync(J, 'utf-8')) : {};
fs.writeFileSync(J, JSON.stringify({ ...prev, ...out }, null, 2));
