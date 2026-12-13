// 13 Dec 2026 (WRITE, DMC, asked by the user): 100 realistic (40 + 60) Theme Park products on supplier 406 "Capital Leisure Tickets" (AUH-004).
// Same product body as seed-suppliers.mjs. Re-runnable: a product whose name already exists is skipped.
// Run:  SESSION_FILE=playwright/.auth/session.json node scripts/seed/seed-capital-leisure-theme-parks.mjs [maxToCreate]
import { api, items } from './seed-lib.mjs';
const SUPPLIER = 406, CATEGORY = 5, THEME_PARK = 74;
const CITY = { AUH: 60, DXB: 61, SHJ: 62, RKT: 63 };
const P = [
  // Abu Dhabi - Yas Island
  ['AUH', 'Ferrari World Abu Dhabi - 2 Day General Admission', 500],
  ['AUH', 'Ferrari World Abu Dhabi - 1 Day Quick Pass', 150],
  ['AUH', 'Ferrari World Abu Dhabi - 1 Day Admission + Roof Walk', 60],
  ['AUH', 'Warner Bros. World Abu Dhabi - 2 Day General Admission', 500],
  ['AUH', 'Warner Bros. World Abu Dhabi - 1 Day Quick Pass', 150],
  ['AUH', 'Yas Waterworld Abu Dhabi - 1 Day General Admission', 500],
  ['AUH', 'Yas Waterworld Abu Dhabi - 2 Day General Admission', 300],
  ['AUH', 'Yas Waterworld Abu Dhabi - 1 Day Fast Pass', 150],
  ['AUH', 'SeaWorld Yas Island Abu Dhabi - 1 Day General Admission', 500],
  ['AUH', 'SeaWorld Yas Island Abu Dhabi - 1 Day Quick Pass', 150],
  ['AUH', 'Yas Island Theme Parks - Any 2 Parks (1 Day Each)', 400],
  ['AUH', 'Yas Island Theme Parks - Any 3 Parks (1 Day Each)', 300],
  ['AUH', 'Yas Island Theme Parks - All 4 Parks (1 Day Each)', 200],
  ['AUH', 'CLYMB Yas Island - Indoor Skydiving + Climbing Combo', 40],
  // Dubai
  ['DXB', 'IMG Worlds of Adventure - 1 Day General Admission', 500],
  ['DXB', 'IMG Worlds of Adventure - 1 Day Fast Track', 150],
  ['DXB', 'Motiongate Dubai - 1 Day General Admission', 500],
  ['DXB', 'Motiongate Dubai - 1 Day Fast Track', 150],
  ['DXB', 'LEGOLAND Dubai - 1 Day General Admission', 500],
  ['DXB', 'LEGOLAND Water Park Dubai - 1 Day General Admission', 400],
  ['DXB', 'LEGOLAND Dubai + LEGOLAND Water Park - 1 Day Combo', 300],
  ['DXB', 'Real Madrid World Dubai - 1 Day General Admission', 400],
  ['DXB', 'Dubai Parks and Resorts - Any 2 Parks 1 Day Pass', 300],
  ['DXB', 'Aquaventure Waterpark Atlantis The Palm - 1 Day General Admission', 500],
  ['DXB', 'Aquaventure Waterpark + The Lost Chambers Aquarium - Combo', 300],
  ['DXB', 'Wild Wadi Waterpark Jumeirah - 1 Day General Admission', 400],
  ['DXB', 'Laguna Waterpark La Mer - 1 Day General Admission', 300],
  ['DXB', 'Ski Dubai Mall of the Emirates - Snow Classic Pass', 300],
  ['DXB', 'Ski Dubai Mall of the Emirates - Snow Premium Pass', 200],
  ['DXB', 'KidZania Dubai Mall - Child Day Admission (4-16 yrs)', 250],
  ['DXB', 'VR Park Dubai Mall - Unlimited Rides Pass', 200],
  ['DXB', 'Global Village Dubai - Entry Ticket (Any Day)', 1000],
  ['DXB', 'Dubai Miracle Garden - Entry Ticket', 800],
  ['DXB', 'Dubai Garden Glow - Entry Ticket', 500],
  ['DXB', 'The Green Planet City Walk - General Admission', 200],
  ['DXB', 'Dubai Safari Park - Explorer Pass', 300],
  // Sharjah / Ras Al Khaimah
  ['SHJ', 'Al Montazah Parks Sharjah - Pearls Kingdom Water Park', 300],
  ['SHJ', 'Al Montazah Parks Sharjah - Island of Legends Amusement Park', 300],
  ['SHJ', 'Al Montazah Parks Sharjah - Both Parks Combo', 200],
  ['RKT', 'Ice Land Water Park Ras Al Khaimah - 1 Day General Admission', 300],
  // 13 Dec 2026, second batch (60 more, asked by the user)
  ['AUH', 'Ferrari World Abu Dhabi - 3 Day General Admission', 300],
  ['AUH', 'Ferrari World Abu Dhabi - Annual Pass', 100],
  ['AUH', 'Ferrari World Abu Dhabi - VIP Experience', 30],
  ['AUH', 'Ferrari World Abu Dhabi - Evening Ticket (After 5 pm)', 300],
  ['AUH', 'Warner Bros. World Abu Dhabi - 3 Day General Admission', 300],
  ['AUH', 'Warner Bros. World Abu Dhabi - Annual Pass', 100],
  ['AUH', 'Warner Bros. World Abu Dhabi - VIP Tour', 30],
  ['AUH', 'Yas Waterworld Abu Dhabi - Annual Pass', 100],
  ['AUH', 'Yas Waterworld Abu Dhabi - Private Cabana Package', 20],
  ['AUH', 'SeaWorld Yas Island Abu Dhabi - 2 Day General Admission', 300],
  ['AUH', 'SeaWorld Yas Island Abu Dhabi - Annual Pass', 100],
  ['AUH', 'SeaWorld Yas Island Abu Dhabi - Admission + Dolphin Encounter', 40],
  ['AUH', 'SeaWorld Yas Island Abu Dhabi - Admission + Behind the Scenes Tour', 40],
  ['AUH', 'Yas Island Theme Parks - Any 2 Parks Quick Pass', 150],
  ['AUH', 'Yas Island Theme Parks - Ferrari World + Warner Bros. World 1 Day Combo', 300],
  ['AUH', 'Yas Island Theme Parks - Yas Waterworld + SeaWorld 1 Day Combo', 300],
  ['AUH', 'Yas Island Theme Parks - Unlimited 3 Day Pass', 200],
  ['AUH', 'CLYMB Yas Island - Indoor Skydiving (2 Flights)', 40],
  ['AUH', 'CLYMB Yas Island - Climbing Wall Session', 40],
  ['AUH', 'Fun Works Yas Mall - Unlimited Play Pass', 150],
  ['DXB', 'IMG Worlds of Adventure - Annual Pass', 100],
  ['DXB', 'IMG Worlds of Adventure - Unlimited Fast Track', 100],
  ['DXB', 'IMG Worlds of Adventure - Evening Ticket (After 6 pm)', 300],
  ['DXB', 'Motiongate Dubai - 2 Day General Admission', 300],
  ['DXB', 'Motiongate Dubai - Annual Pass', 100],
  ['DXB', 'LEGOLAND Dubai - 2 Day General Admission', 300],
  ['DXB', 'LEGOLAND Dubai - Annual Pass', 100],
  ['DXB', 'LEGOLAND Dubai - Q-Bot Fast Pass', 100],
  ['DXB', 'LEGOLAND Water Park Dubai - Private Cabana', 20],
  ['DXB', 'Real Madrid World Dubai - Fast Track', 150],
  ['DXB', 'Real Madrid World Dubai - Annual Pass', 100],
  ['DXB', 'Dubai Parks and Resorts - Any 3 Parks 1 Day Pass', 200],
  ['DXB', 'Dubai Parks and Resorts - All Parks Annual Pass', 100],
  ['DXB', 'Dubai Theme Parks - IMG Worlds + Motiongate 1 Day Combo', 200],
  ['DXB', 'Aquaventure Waterpark Atlantis The Palm - Fast Track Pass', 150],
  ['DXB', 'Aquaventure Waterpark Atlantis The Palm - Private Cabana', 20],
  ['DXB', 'Aquaventure Waterpark Atlantis The Palm - Annual Pass', 100],
  ['DXB', 'Aquaventure Waterpark + Dolphin Bay Shallow Water Interaction', 40],
  ['DXB', 'Wild Wadi Waterpark Jumeirah - Fast Track Pass', 150],
  ['DXB', 'Wild Wadi Waterpark Jumeirah - Annual Pass', 100],
  ['DXB', 'Laguna Waterpark La Mer - Annual Pass', 100],
  ['DXB', 'Ski Dubai Mall of the Emirates - Snow Plus Pass', 300],
  ['DXB', 'Ski Dubai Mall of the Emirates - Penguin Encounter', 30],
  ['DXB', 'Ski Dubai Mall of the Emirates - Snow Bullet Zipline', 60],
  ['DXB', 'KidZania Dubai Mall - Family Pack (2 Adults + 2 Children)', 100],
  ['DXB', 'VR Park Dubai Mall - 5 Ride Pass', 200],
  ['DXB', 'Play DXB The Dubai Mall - Unlimited Pass', 200],
  ['DXB', 'Global Village Dubai - VIP Pack', 50],
  ['DXB', 'Global Village Dubai - Carnival Wonder Pass', 500],
  ['DXB', 'Dubai Miracle Garden + Butterfly Garden Combo', 400],
  ['DXB', 'Dubai Garden Glow + Dinosaur Park Combo', 300],
  ['DXB', 'The Green Planet City Walk - Behind the Scenes Tour', 30],
  ['DXB', 'Dubai Safari Park - Explorer Pass + Safari Journey', 200],
  ['SHJ', 'Al Montazah Parks Sharjah - Pearls Kingdom Annual Pass', 100],
  ['SHJ', 'Al Montazah Parks Sharjah - Island of Legends Family Pack', 100],
  ['SHJ', 'Adventureland Sahara Centre Sharjah - Unlimited Rides Pass', 200],
  ['RKT', 'Ice Land Water Park Ras Al Khaimah - Fast Track Pass', 100],
  ['RKT', 'Ice Land Water Park Ras Al Khaimah - Family Pack', 100],
  ['RKT', 'Ice Land Water Park Ras Al Khaimah - Private Cabana', 20],
  ['RKT', 'Ice Land Water Park Ras Al Khaimah - Evening Ticket (After 3 pm)', 300],
];
const N = 100;
if (P.length !== N || new Set(P.map(p => p[1])).size !== N) throw new Error(`list must be ${N} unique products, has ${P.length}`);
const max = Number(process.argv[2] || N);
const listProducts = async () => items((await api('GET', `/suppliers/${SUPPLIER}/products`)).json);
const have = (await listProducts()).map(p => p.serviceName);
const week = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
const age = { includeInfant: true, infantFrom: 0, infantTo: 2, includeChild: true, childFrom: 3, childTo: 11, adultFrom: 12, adultTo: 99 };
let made = 0, failed = 0;
for (const [c, name, cap] of P) {
  if (have.includes(name)) { console.log('skip (exists)', name); continue; }
  if (made >= max) break;
  const r = await api('POST', `/suppliers/${SUPPLIER}/products`, { id: 0, supplierId: SUPPLIER, serviceCategoryId: CATEGORY, serviceTypeId: THEME_PARK, serviceName: name,
    cityId: CITY[c], isActive: true, operatingDays: week, agePolicy: age, availableB2B: true, availableB2C: true, saleMode: 0, instantConfirmation: true,
    serviceDescriptionHtml: `<p>${name}. E-ticket issued by Capital Leisure Tickets, valid for the selected visit date.</p>`,
    serviceOn: 'Pax', maxCapacity: cap, isSic: false, sicName: null, isChauffeur: false, hasInternet: false });
  r.ok ? made++ : failed++;
}
const after = await listProducts();
console.log(`created ${made}, failed ${failed}; supplier now has ${after.length} products, theme park list present: ${P.filter(p => after.some(a => a.serviceName === p[1])).length}/${N}`);
