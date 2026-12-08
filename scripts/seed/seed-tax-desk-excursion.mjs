// 8 Dec 2026 (WRITE, NEW company only): the Core / Accounts items that needed suppliers first:
//  - Tax Details: UAE VAT 5% for Abu Dhabi + Dubai on every taxable service type, VAT 0% on UAE Tourist Visa, India GST 18% for Delhi + Maharashtra
//  - Desk Locations: our hospitality desks with their partner hotels
//  - Excursion Setup: daily time slots for every excursion product (Dec 2026 - Dec 2027)
// Re-runnable (skips rows that exist).
import { api, list, items, note } from './seed-lib.mjs';
const by = (arr, k = 'name') => Object.fromEntries(arr.map(x => [x[k], x.id]));
const tax = by(await list('/accounts/tax')); const states = by(await list('/core/region/states')); const types = by(await list('/core/product/types'));

// ---- tax details
const UAE_TAXABLE = ['Hotel', 'Resort', 'Hotel Apartment', 'Private Villa', 'City Tour', 'Desert Safari', 'Theme Park', 'Attraction Ticket', 'Water Activity', 'Cultural Experience', 'Private Transfer', 'Shared Transfer', 'Inter-city Transfer', 'Chauffeur Driven', 'Self Drive', 'Dinner Cruise', 'Fine Dining', 'Dhow Cruise', 'Yacht Charter'];
const rows = [];
for (const st of ['Abu Dhabi', 'Dubai']) { for (const t of UAE_TAXABLE) rows.push([`UAE VAT 5% (Standard Rated)`, st, t, '5']); rows.push(['UAE VAT 0% (Zero Rated)', st, 'UAE Tourist Visa', '0']); rows.push(['UAE VAT 0% (Zero Rated)', st, 'Travel Insurance', '0']); }
for (const st of ['Delhi', 'Maharashtra']) for (const t of ['Hotel', 'Private Transfer', 'Travel Insurance']) rows.push(['India GST 18% (Services)', st, t, '18']);
const have = await list('/accounts/taxdetail');
let made = 0;
for (const [tx, st, t, v] of rows) {
  if (have.some(h => h.taxId === tax[tx] && h.stateId === states[st] && h.serviceTypeId === types[t] && h.isActive !== false)) continue;
  const r = await api('POST', '/accounts/taxdetail', { type: 'Both', taxId: tax[tx], stateId: states[st], serviceTypeId: types[t], fromDate: '2026-01-01', rangeFrom: '0', rangeTo: '99999999', value: v, isActive: true });
  if (r.ok) made++;
}
console.log('tax details created', made, 'of', rows.length);

// ---- desk locations
const sup = by(await list('/supplier/suppliers'));
const desks = [
  ['Downtown Dubai Hospitality Desk', ['Address Downtown', 'Rove Downtown']],
  ['Palm Jumeirah Hospitality Desk', ['Atlantis The Palm']],
  ['Yas & Saadiyat Hospitality Desk', ['W Abu Dhabi - Yas Island', 'Jumeirah at Saadiyat Island Resort']],
  ['Abu Dhabi Corniche Hospitality Desk', ['Emirates Palace Mandarin Oriental, Abu Dhabi']],
];
const haveD = await list('/core/region/desk-locations');
for (const [name, hotels] of desks) {
  if (haveD.some(d => d.name === name)) continue;
  const r = await api('POST', '/core/region/desk-locations', { name, partnerSupplierIds: hotels.map(h => sup[h]).filter(Boolean), isActive: true });
  if (r.ok) note('deskLocation', name, r.json?.id ?? r.json);
}

// ---- excursion time slots
const SLOTS = {
  'Evening Desert Safari with BBQ Dinner': [['15:00', '21:30', 60]],
  'Morning Desert Safari with Dune Bashing': [['08:00', '12:00', 30]],
  'Dubai City Tour - Half Day': [['09:00', '13:00', 40], ['14:00', '18:00', 40]],
  'Abu Dhabi City Tour with Sheikh Zayed Grand Mosque - Full Day': [['08:00', '18:00', 40]],
  'Ferrari World Abu Dhabi - 1 Day General Admission': [['11:00', '20:00', 500]],
  'Warner Bros. World Abu Dhabi - 1 Day General Admission': [['11:00', '20:00', 500]],
  'Burj Khalifa At the Top - Levels 124 & 125 (Non-prime hours)': [['10:00', '10:30', 60], ['11:00', '11:30', 60], ['12:00', '12:30', 60], ['13:00', '13:30', 60], ['14:00', '14:30', 60], ['20:00', '20:30', 60], ['21:00', '21:30', 60]],
  'Louvre Abu Dhabi - General Admission': [['10:00', '18:30', 300]],
};
const allDays = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
const louvre = { ...allDays, monday: false }; // the Louvre Abu Dhabi is closed on Mondays
for (const p of (await api('GET', '/excursions/setup/products')).json || []) {
  const want = SLOTS[p.name]; if (!want) { console.log('no slots planned for', p.name); continue; }
  const haveS = items((await api('GET', `/excursions/setup/products/${p.id}/timeslots`)).json).map(s => String(s.startTime).slice(0, 5));
  for (const [i, [from, to, cap]] of want.entries()) {
    if (haveS.includes(from)) continue;
    await api('POST', `/excursions/setup/products/${p.id}/timeslots`, { id: null, productSubServiceId: null, startTime: from + ':00', endTime: to + ':00', capacity: cap, validFrom: '2026-12-01', validTo: '2027-12-31', days: /Louvre/.test(p.name) ? louvre : allDays, isActive: true, sortOrder: i + 1 });
  }
}
console.log('excursions:', ((await api('GET', '/excursions/setup/products')).json || []).map(p => `${p.name} [${p.timeslotCount}]`).join(' | '));
