// 13 Dec 2026 (WRITE, DMC, asked by the user): on the first 40 theme park products of Capital Leisure Tickets (supplier 406, ids 117-156)
// turn on Sub services (2-3 realistic ticket options each) and add Group pricing bands (groupConsiderations).
// Also sets the required "Service by" = Pax on all 100 seeded products (it was left empty by seed-capital-leisure-theme-parks.mjs).
// Re-runnable: a product that already has sub services / bands keeps them.
// Run:  SESSION_FILE=playwright/.auth/session.json node scripts/seed/seed-capital-leisure-subservices.mjs [onlyId]
import { api } from './seed-lib.mjs';
const FIRST40 = Array.from({ length: 40 }, (_, i) => 117 + i), ALL100 = Array.from({ length: 100 }, (_, i) => 117 + i);
const ONLY = Number(process.argv[2]) || null;

const s = (description, fromTime = null, toTime = null, extra = {}) => ({ description, displayName: description, longDescription: null, fromTime, toTime, durationMinutes: null, ...extra });
function subServicesFor(n) {
  if (/Ski Dubai/.test(n)) return [s('Morning Session', '10:00:00', '14:00:00'), s('Afternoon Session', '14:00:00', '18:00:00'), s('Evening Session', '18:00:00', '23:00:00')];
  if (/Roof Walk/.test(n)) return [s('Day Session', '11:00:00', '16:00:00', { durationMinutes: 90, heightFrom: 130 }), s('Sunset Session', '16:30:00', '19:00:00', { durationMinutes: 90, heightFrom: 130 })];
  if (/CLYMB/.test(n)) return [s('Off-Peak (Mon-Thu)', '12:00:00', '22:00:00', { durationMinutes: 60, heightFrom: 110 }), s('Peak (Fri-Sun & Public Holidays)', '10:00:00', '22:00:00', { durationMinutes: 60, heightFrom: 110 })];
  if (/Quick Pass|Fast Pass|Fast Track/.test(n)) return [s('Fast Track - Single Ride Access'), s('Fast Track - Unlimited Rides')];
  if (/Any 2|Any 3|All 4|Combo|\+ /.test(n)) return [s('Dated Ticket (Fixed Visit Dates)'), s('Open-Dated Ticket (Valid 30 Days)')];
  if (/Global Village|Miracle Garden|Garden Glow/.test(n)) return [s('Weekday Entry (Sun-Thu)', '16:00:00', '23:30:00'), s('Any Day Entry', '16:00:00', '23:30:00')];
  if (/KidZania|VR Park|Green Planet/.test(n)) return [s('Weekday Pass (Mon-Thu)', '10:00:00', '22:00:00'), s('Weekend Pass (Fri-Sun)', '10:00:00', '23:00:00')];
  if (/Safari Park/.test(n)) return [s('Morning Slot', '09:00:00', '13:00:00'), s('Afternoon Slot', '13:00:00', '18:00:00')];
  if (/Water ?[Pp]ark|Waterworld|Aquaventure|Wild Wadi|Pearls Kingdom/.test(n))
    return [s('Standard Admission', '10:00:00', '18:00:00'), s('Admission + Meal Voucher', '10:00:00', '18:00:00'), s('Admission + Locker & Towel', '10:00:00', '18:00:00')];
  return [s('Standard Admission', '11:00:00', '20:00:00'), s('Admission + Meal Voucher', '11:00:00', '20:00:00'), s('Admission + Quick Pass', '11:00:00', '20:00:00')];
}
// bands run on from each other and the last is open-ended, as the Group pricing screen asks ("so every group size has one")
const BANDS = [['Individual', 1, 9], ['Small Group', 10, 24], ['Group', 25, 49], ['Large Group', 50, 99999]];
const bandsFor = old => BANDS.map(([name, f, t]) => ({ id: old.find(g => g.name === name)?.id ?? null, name, paxFrom: f, paxTo: t }));

let ok = 0, bad = 0;
for (const id of ONLY ? [ONLY] : ALL100) {
  const p = (await api('GET', `/suppliers/products/${id}`)).json;
  if (p?.supplierId !== 406) { console.log('skip, not Capital Leisure', id); continue; }
  const body = { ...p, serviceBy: p.serviceBy || 'Pax' };
  if (FIRST40.includes(id)) {
    if (!p.subServices?.length) Object.assign(body, { hasSubServices: true, subServices: subServicesFor(p.serviceName).map((x, i) => ({ id: null, images: [], vehicleCategory: null, language: null, luggageCount: null, heightFrom: null, heightTo: null, maxAdults: null, maxChildren: null, ...x, sortOrder: i + 1 })) });
    const want = bandsFor(p.groupConsiderations || []), key = g => g.map(x => [x.name, x.paxFrom, x.paxTo]).join('|');
    if (key(p.groupConsiderations || []) !== key(want)) body.groupConsiderations = want;
    else if (p.subServices?.length && p.serviceBy) continue;
  } else if (p.serviceBy) continue;
  const r = await api('PUT', `/suppliers/products/${id}`, body);
  r.ok ? ok++ : (bad++, console.log('   !! failed', id, p.serviceName));
}
console.log(`updated ${ok}, failed ${bad}`);
