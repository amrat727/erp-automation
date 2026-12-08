// 8 Dec 2026 (WRITE, NEW company only): Portal CMS content for the DMC company, built on its real contracts / promotions:
// branding, login slider, sponsored offers, deal cards and the storefront (hero, offers, routes, destinations, hotels,
// testimonials, why-book items, settings). Photos = the free-licence photos already uploaded (photos/uploads.json).
// Everything is published. Re-runnable: an entry with the same title/name is left alone.
import fs from 'fs';
import 'dotenv/config';
import { api } from './seed-lib.mjs';
const CO = 3;
const up = JSON.parse(fs.readFileSync('data/real-company/photos/uploads.json', 'utf-8'));
const img = k => { if (!up[k]) throw new Error('no photo ' + k); return up[k].url; };
const [LOCAL, DOMAIN] = String(process.env.NEW_USER_EMAIL_DOMAIN || '').replace(/^@/, '').split('@');
const AED = (amount, per) => ({ amount, currency: 'AED', ...(per ? { per } : {}) });

async function put(kind, items, key = d => d.title ?? d.name ?? d.image, itemKey = null) {
  const have = (await api('GET', `/core/portal-content?companyId=${CO}&kind=${kind}`)).json.entries || [];
  for (const d of items) {
    if (have.some(e => key(e.draft) === key(d))) continue;
    const r = await api('POST', '/core/portal-content', { companyId: CO, kind, itemKey, agentId: null, draft: d, publish: true });
    if (!r.ok) console.log(`   !! ${kind} "${key(d)}" not saved`);
  }
  const now = (await api('GET', `/core/portal-content?companyId=${CO}&kind=${kind}`)).json.entries || [];
  console.log(`${kind.padEnd(16)} ${now.length} entries, ${now.filter(e => e.published).length} published`);
}

// ---- branding (logo + tab icon were set by the platform admin; keep them)
const portal = (await api('GET', `/core/companies/${CO}/portal`)).json;
const loginPhotos = ['a1_5', 'd4_4', 'e1_1', 'camel_3'].map(img);
await api('PUT', `/core/Companies/${CO}/portal`, { branding: { ...portal.branding, portalName: 'DM Partner Portal', accentColor: '#B07A2A',
  supportEmail: `${LOCAL}+partners@${DOMAIN}`, supportPhone: '+971 4 555 0100', copyrightName: 'Destination Management LLC', copyrightUrl: null, loginImageUrls: loginPhotos }, domains: portal.domains });

await put('slider', loginPhotos.map((image, i) => ({ image, order: i + 1 })));

await put('spotlight', [
  { product: 'hotel', sponsor: 'Atlantis The Palm', title: 'Early bird 20% at Atlantis The Palm', subtitle: 'Book 60 days ahead, stay 3 nights or more. Aquaventure Waterpark and The Lost Chambers included.', image: img('a1_5'), badge: 'Save 20%', fromPrice: AED(1390, 'night'), ctaText: 'Search Hotels', endDate: '2027-11-30', priority: 1 },
  { product: 'hotel', sponsor: 'Emirates Palace', title: 'Summer: stay 3, pay 2 at Emirates Palace', subtitle: 'One free night in every three, June to mid-September, breakfast included.', image: img('e1_1'), badge: 'Free night', fromPrice: AED(1180, 'night'), ctaText: 'Search Hotels', endDate: '2027-09-15', priority: 2 },
  { product: 'activity', sponsor: 'Arabian Dunes Tours', title: 'Desert safari groups: 10% off for 6 guests or more', subtitle: 'Evening safari with BBQ dinner or morning dune bashing, hotel pick-up in Dubai.', image: img('safari_1'), badge: 'Group deal', fromPrice: AED(165, 'person'), ctaText: 'Search Activities', endDate: '2027-11-30', priority: 3 },
]);

const deal = (o) => ({ onHome: false, onSearch: true, ...o });
await put('deal', [
  deal({ product: 'hotel', title: 'W Abu Dhabi - Yas Island', subtitle: 'Yas Island · breakfast included · 15% early bird', image: img('w2_1'), badge: 'Book 45 days ahead', fromPrice: AED(1320, 'night'), validTo: '2027-05-31', order: 1, onHome: true }),
  deal({ product: 'hotel', title: 'Jumeirah at Saadiyat Island Resort', subtitle: 'Saadiyat beach · summer escape 25% off', image: img('j2_1'), badge: 'Summer 25% off', fromPrice: AED(1100, 'night'), validTo: '2027-09-15', order: 2, onHome: true }),
  deal({ product: 'hotel', title: 'Rove Downtown', subtitle: 'Downtown Dubai · last-minute 10% off', image: img('d3_3'), badge: 'Last minute', fromPrice: AED(450, 'night'), validTo: '2027-10-31', order: 3 }),
  deal({ product: 'activity', title: 'Evening desert safari with BBQ dinner', subtitle: 'Dubai · 4x4 dune drive, camel ride, live shows', image: img('camel_3'), badge: 'Best seller', fromPrice: AED(165, 'person'), order: 4, onHome: true }),
  deal({ product: 'activity', title: 'Burj Khalifa At the Top', subtitle: 'Levels 124 and 125 · timed tickets', image: img('deck_1'), badge: 'Instant confirmation', fromPrice: AED(185, 'person'), order: 5, onHome: true }),
  deal({ product: 'activity', title: 'Dhow cruise dinner, Dubai Marina', subtitle: 'Two hours, international buffet, Tanoura show', image: img('dhow_3'), fromPrice: AED(190, 'person'), order: 6 }),
  deal({ product: 'activity', title: 'Ferrari World Abu Dhabi', subtitle: 'One-day general admission · Yas Island', image: img('coaster_4'), fromPrice: AED(340, 'person'), order: 7 }),
  deal({ product: 'transfers', title: 'DXB airport to Dubai hotel, private sedan', subtitle: 'Meet and greet, 60 minutes free waiting', image: img('sedan2_4'), fromPrice: AED(210), order: 8 }),
  deal({ product: 'visa', title: 'UAE tourist visa, 30 days', subtitle: 'E-visa in 3-4 working days', image: img('passport_2'), badge: 'Fast processing', fromPrice: AED(375, 'person'), order: 9 }),
]);

// ---- storefront
await put('sf.hero', [
  { title: 'Abu Dhabi, beyond the skyline', eyebrow: 'Yas & Saadiyat islands', subtitle: 'Beach resorts, theme parks and the Louvre, all on one trip.', imageDesktop: img('a1_5'), ctaLabel: 'Find hotels', product: 'hotel', startDate: '2026-12-01', endDate: '2027-11-30', order: 1 },
  { title: 'Dubai nights on the water', eyebrow: 'Dhow cruises & marina dinners', subtitle: 'Dinner cruises along Dubai Marina, every evening.', imageDesktop: img('marina_4'), ctaLabel: 'See activities', product: 'activity', startDate: '2026-12-01', endDate: '2027-11-30', order: 2 },
  { title: 'Into the dunes', eyebrow: 'Desert safaris', subtitle: 'Sunset 4x4 drives, camel rides and a BBQ under the stars.', imageDesktop: img('camel_3'), ctaLabel: 'Book a safari', product: 'activity', startDate: '2026-12-01', endDate: '2027-11-30', order: 3 },
]);
await put('sf.offer', [
  { title: 'Atlantis The Palm - 20% early bird', subtitle: 'Book 60 days ahead, 3 nights or more', image: img('a4_5'), product: 'hotel', fromPrice: AED(1390, 'night'), ctaLabel: 'See hotel', startDate: '2026-12-01', endDate: '2027-11-30', order: 1 },
  { title: 'Summer at Saadiyat - 25% off', subtitle: 'June to mid-September', image: img('j2_3'), product: 'hotel', fromPrice: AED(1100, 'night'), ctaLabel: 'See hotel', startDate: '2027-04-01', endDate: '2027-09-15', order: 2 },
  { title: 'Safari for six or more - 10% off', subtitle: 'Morning or evening desert safari', image: img('safari_1'), product: 'activity', fromPrice: AED(165, 'person'), ctaLabel: 'See safaris', startDate: '2026-12-01', endDate: '2027-11-30', order: 3 },
]);
await put('sf.route', [
  { origin: 'BOM', originName: 'Mumbai', destination: 'DXB', destinationName: 'Dubai', image: img('d4_4'), order: 1 },
  { origin: 'DEL', originName: 'New Delhi', destination: 'DXB', destinationName: 'Dubai', image: img('marina_4'), order: 2 },
  { origin: 'LHR', originName: 'London Heathrow', destination: 'AUH', destinationName: 'Abu Dhabi', image: img('e3_1'), order: 3 },
  { origin: 'RUH', originName: 'Riyadh', destination: 'DXB', destinationName: 'Dubai', image: img('d1_4'), order: 4 },
], d => d.origin + d.destination);
await put('sf.destination', [
  { name: 'Dubai', cityCode: 'DXB', product: 'hotel', image: img('d1_4'), order: 1 },
  { name: 'Abu Dhabi', cityCode: 'AUH', product: 'hotel', image: img('a1_5'), order: 2 },
  { name: 'Dubai activities', cityCode: 'DXB', product: 'activity', image: img('dhow_4'), order: 3 },
  { name: 'Abu Dhabi activities', cityCode: 'AUH', product: 'activity', image: img('mosque_1'), order: 4 },
]);
await put('sf.hotel', [
  { name: 'W Abu Dhabi - Yas Island', cityCode: 'AUH', cityName: 'Abu Dhabi', image: img('w1_2'), stars: 5, order: 1 },
  { name: 'Emirates Palace Mandarin Oriental, Abu Dhabi', cityCode: 'AUH', cityName: 'Abu Dhabi', image: img('e2_1'), stars: 5, order: 2 },
  { name: 'Jumeirah at Saadiyat Island Resort', cityCode: 'AUH', cityName: 'Abu Dhabi', image: img('j1_6'), stars: 5, order: 3 },
  { name: 'Atlantis The Palm', cityCode: 'DXB', cityName: 'Dubai', image: img('a2_2'), stars: 5, order: 4 },
  { name: 'Address Downtown', cityCode: 'DXB', cityName: 'Dubai', image: img('d2_2'), stars: 5, order: 5 },
  { name: 'Rove Downtown', cityCode: 'DXB', cityName: 'Dubai', image: img('r3_3'), stars: 3, order: 6 },
]);
await put('sf.testimonial', [
  { name: 'Ananya K., Bengaluru', quote: 'Airport pick-up was waiting for us at 3 am and the desert safari was the highlight of our trip.', rating: 5, order: 1 },
  { name: 'James & Sarah T., Leeds', quote: 'Two nights at Saadiyat and three in Dubai, with every transfer on time. We would book again.', rating: 5, order: 2 },
  { name: 'Khalid A., Riyadh', quote: 'Good family rates at Atlantis and quick answers on WhatsApp when we changed our dates.', rating: 4, order: 3 },
  { name: 'Meera S., Mumbai', quote: 'Visa came in three days and the dhow cruise dinner was lovely.', rating: 5, order: 4 },
]);
await put('sf.usp', [
  { title: 'Local team in Dubai and Abu Dhabi', icon: 'badge-check', placement: 'trust', order: 1 },
  { title: '24/7 support during your trip', icon: 'badge-check', placement: 'trust', order: 2 },
  { title: 'Direct contracts with every hotel', icon: 'badge-check', placement: 'trust', order: 3 },
  { title: 'Pay in AED, USD, GBP, SAR or INR', icon: 'badge-check', placement: 'trust', order: 4 },
]);
// SEO per storefront page (itemKey = page key; there is no "visa" page key - refused as INVALID_CONTENT)
for (const [k, title, description, heading, intro, ph] of [
  ['home', 'Dubai & Abu Dhabi hotels, tours and transfers | Destination Management', 'Book hotels, desert safaris, theme parks, airport transfers and UAE visas in Dubai and Abu Dhabi with a local team.', 'Your local partner for Dubai and Abu Dhabi', 'Hand-picked hotels, tours and transfers with 24/7 support during your trip.', 'a1_5'],
  ['hotels', 'Hotels in Dubai and Abu Dhabi | Destination Management', 'Beach resorts on Saadiyat and the Palm, city hotels in Downtown Dubai: direct rates with breakfast options.', 'Hotels in Dubai and Abu Dhabi', 'From Rove Downtown to Emirates Palace, every hotel is contracted directly.', 'e1_1'],
  ['activities', 'Desert safaris, dhow cruises and theme parks | Destination Management', 'Evening desert safari with BBQ, Dubai Marina dhow dinner, Ferrari World and Burj Khalifa At the Top tickets.', 'Things to do in the UAE', 'Safaris, cruises, city tours and theme parks with hotel pick-up.', 'safari_1'],
  ['transfers', 'Airport transfers in Dubai and Abu Dhabi | Destination Management', 'Private sedans, vans and seat-in-coach from DXB and AUH airports, with meet and greet.', 'Airport and inter-city transfers', 'Private or shared, with 60 minutes free waiting at the airport.', 'sedan2_4'],
]) await put('sf.seo', [{ title, description, heading, intro, image: img(ph) }], d => d.title, k);
await put('sf.settings',[{ siteName: 'Destination Management', tagline: 'Your local partner for Dubai and Abu Dhabi', nationality: 'AE' }], d => d.siteName, 'site');
