// 13 Dec 2026 (WRITE, DMC, user said "Yes, fix them"): bring the 100 Capital Leisure theme park products (supplier 406, ids 117-216)
// in line with the (i) tooltips on the product screen:
//  1. Sub services = "options — vehicle, language, timing and luggage": the first 40 get TIMING options only (entry times / sessions).
//  2. Dynamic ticket = "A ticket is generated per booking": on for all 100 (e-tickets issued per booking).
//  3. Height = "Passenger height allowed, min to max": set where the whole ticket has a minimum height (Roof Walk, Snow Bullet zipline).
//  4. Age policy: KidZania products follow KidZania's own bands (child 4-16, adult 17+).
// Re-runnable. Run:  SESSION_FILE=playwright/.auth/session.json node scripts/seed/seed-capital-leisure-fixes.mjs [onlyId]
import { api } from './seed-lib.mjs';
const ONLY = Number(process.argv[2]) || null;
const FIRST40 = new Set(Array.from({ length: 40 }, (_, i) => 117 + i));

const o = (name, from, to, extra = {}) => ({ description: name, displayName: name, fromTime: from + ':00', toTime: to + ':00', ...extra });
function timingOptions(n) {
  if (/Ski Dubai/.test(n)) return [o('Morning Session', '10:00', '14:00'), o('Afternoon Session', '14:00', '18:00'), o('Evening Session', '18:00', '23:00')];
  if (/Roof Walk/.test(n)) return [o('Day Session', '11:00', '16:00', { durationMinutes: 90, heightFrom: 130 }), o('Sunset Session', '16:30', '19:00', { durationMinutes: 90, heightFrom: 130 })];
  if (/Safari Park/.test(n)) return [o('Morning Slot', '09:00', '13:00'), o('Afternoon Slot', '13:00', '18:00')];
  if (/CLYMB/.test(n)) return [o('Day Session', '12:00', '17:00', { durationMinutes: 60 }), o('Evening Session', '17:00', '22:00', { durationMinutes: 60 })];
  if (/KidZania/.test(n)) return [o('Morning Session', '10:00', '15:00'), o('Afternoon Session', '15:00', '21:00')];
  if (/VR Park/.test(n)) return [o('Day Entry', '10:00', '17:00'), o('Evening Entry', '17:00', '23:30')];
  if (/Green Planet/.test(n)) return [o('Morning Entry', '10:00', '14:00'), o('Afternoon Entry', '14:00', '18:00')];
  if (/Miracle Garden/.test(n)) return [o('Day Entry', '09:00', '16:00'), o('Evening Entry', '16:00', '21:00')];
  if (/Global Village/.test(n)) return [o('Evening Entry', '16:00', '23:30'), o('Late Entry (from 20:00)', '20:00', '23:30')];
  if (/Garden Glow/.test(n)) return [o('Evening Entry', '16:00', '23:00'), o('Late Entry (from 20:00)', '20:00', '23:00')];
  if (/Water ?[Pp]ark|Waterworld|Aquaventure|Wild Wadi|Pearls Kingdom/.test(n)) return [o('Full Day Entry', '10:00', '18:00'), o('Afternoon Entry (from 14:00)', '14:00', '18:00')];
  return [o('Full Day Entry', '11:00', '20:00'), o('Afternoon Entry (from 15:00)', '15:00', '20:00')];
}
const HEIGHT = { 'Roof Walk': [130, null], 'Snow Bullet Zipline': [120, null] };

let ok = 0, bad = 0, same = 0;
for (let id = 117; id <= 216; id++) {
  if (ONLY && id !== ONLY) continue;
  const p = (await api('GET', `/suppliers/products/${id}`)).json;
  if (p?.supplierId !== 406) { console.log('skip, not Capital Leisure', id); continue; }
  const b = { ...p, isDynamicTicket: true };
  if (FIRST40.has(id)) {
    const want = timingOptions(p.serviceName);
    const now = (p.subServices || []).map(s => [s.description, s.fromTime, s.toTime].join('|')).join(';');
    if (now !== want.map(s => [s.description, s.fromTime, s.toTime].join('|')).join(';'))
      b.subServices = want.map((s, i) => ({ id: null, longDescription: null, images: [], vehicleCategory: null, language: null, durationMinutes: null, luggageCount: null, heightFrom: null, heightTo: null, maxAdults: null, maxChildren: null, ...s, sortOrder: i + 1 }));
    b.hasSubServices = true;
  }
  const h = Object.entries(HEIGHT).find(([k]) => p.serviceName.includes(k))?.[1];
  if (h) Object.assign(b, { hasHeightPolicy: true, heightFrom: h[0], heightTo: h[1] });
  if (/KidZania/.test(p.serviceName)) b.agePolicy = { includeInfant: true, infantFrom: 0, infantTo: 3, includeChild: true, childFrom: 4, childTo: 16, adultFrom: 17, adultTo: 99 };
  if (JSON.stringify(b) === JSON.stringify(p)) { same++; continue; }
  const r = await api('PUT', `/suppliers/products/${id}`, b);
  r.ok ? ok++ : (bad++, console.log('   !! failed', id, p.serviceName));
}
console.log(`updated ${ok}, unchanged ${same}, failed ${bad}`);
