// 8 Dec 2026 (WRITE, NEW company only): room allotments for the 6 DMC hotels and real-looking promotions on the approved contracts.
// Allotment: one block per season (fewer rooms and a longer release at Festive Peak, more rooms in Summer). Promotions are approved.
// Re-runnable: an allotment / promotion with the same name is left alone.
import fs from 'fs';
import { api, list, items, note, registry } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/contracts.json', 'utf-8'));
const ALL = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
const contracts = await list('/suppliers/services/contracts');
const conOf = sid => contracts.find(c => c.supplierId === sid && c.isActive && c.status === 2);

// rooms per night per room product, by season; [release days at Festive Peak, otherwise]
const ALLOT = {
  'w-abu-dhabi': { units: { 'Wonderful Room': 10, 'Spectacular Room': 8, 'Marvelous Suite': 3, 'WOW Suite': 1 }, release: [30, 14] },
  'emirates-palace': { units: { 'Deluxe Room Garden View': 8, 'Deluxe Room Sea View': 6, 'One Bedroom Suite Sea View': 2 }, release: [30, 14] },
  'jumeirah-saadiyat': { units: { 'Deluxe Room Garden View': 8, 'Deluxe Room Sea View': 6, 'Family Suite': 3 }, release: [30, 14] },
  'atlantis-palm': { units: { 'Deluxe Room Palm View': 15, 'Deluxe Room Ocean View': 10, 'Imperial Club King Room Ocean View': 4 }, release: [45, 21] },
  'address-downtown': { units: { 'Deluxe Room City View': 8, 'Deluxe Room Burj Khalifa View': 6, 'Fountain View Suite': 2 }, release: [30, 10] },
  'rove-downtown': { units: { 'Rover Room': 15, 'Rover Room Burj Khalifa View': 8 }, release: [21, 7] },
};
const SEASON_UNITS = { 'Festive Peak': 0.5, Summer: 1.5 };

for (const [key, a] of Object.entries(ALLOT)) {
  const sid = registry.supplier[key], con = conOf(sid);
  if (!con) { console.log('!! no approved contract for', key); continue; }
  const name = `${con.contractName.replace(/ Net$/, '')} Allotment`;
  const have = await list(`/suppliers/${sid}/service-types/${con.serviceTypeId}/allotments`);
  if (have.some(x => x.allotmentName === name)) { console.log('=', name, 'exists'); continue; }
  const prods = items((await api('GET', `/suppliers/${sid}/products`)).json);
  const rooms = Object.entries(a.units).map(([n, u]) => ({ p: prods.find(x => x.serviceName === n), u })).filter(x => x.p);
  // never more rooms than the product's inventory (the API refuses it)
  for (const r of rooms) r.inv = (await api('GET', `/suppliers/products/${r.p.id}`)).json.inventory ?? 999;
  const blocks = D.seasons.map(s => {
    const f = SEASON_UNITS[s.name] ?? 1, peak = s.name === 'Festive Peak';
    const br = rooms.map(r => ({ supplierProductId: r.p.id, maxUnits: Math.min(r.inv, Math.max(1, Math.round(r.u * f))) }));
    return { fromDate: s.from, toDate: s.to, marketId: null, maxUnits: br.reduce((t, r) => t + r.maxUnits, 0), rooms: br, bookBefore: 0, releaseDays: peak ? a.release[0] : a.release[1], isOnRequest: false, isBlocked: false };
  });
  const body = { supplierId: sid, serviceTypeId: con.serviceTypeId, allotmentName: name, allotmentCode: con.contractCode.replace('-2627', '-ALT'), allotmentType: 0, unitName: 'Room',
    supplierProductId: null, rooms: rooms.map(r => ({ supplierProductId: r.p.id, name: r.p.serviceName, pooledUnits: 0, releaseDays: null, bookBefore: null })),
    serviceContractId: con.id, validFrom: D.validFrom, validTo: D.validTo, isPooled: false, pooledUnits: 0, releaseDays: a.release[1], autoRelease: true, notifyByEmail: true, isActive: true,
    remarks: `Guaranteed allotment. Release ${a.release[1]} days before arrival (${a.release[0]} days at Festive Peak); unsold rooms go back to the hotel automatically.`, blocks };
  const r = await api('POST', `/suppliers/${sid}/service-types/${con.serviceTypeId}/allotments`, body);
  if (r.ok) note('allotment', name, typeof r.json === 'number' ? r.json : r.json?.id);
}

// ---- promotions
const P = [
  { s: 'w-abu-dhabi', name: 'Early Bird 15% - book 45 days ahead', code: 'WAUH-EB15', bookBefore: 45, minNights: 2, disc: [[15, '2027-01-06', '2027-05-31']], blackout: ['2026-12-20', '2027-01-05', 'Festive Peak'] },
  { s: 'w-abu-dhabi', name: 'Summer Stay 4 Pay 3', code: 'WAUH-S4P3', minNights: 4, stayPay: [4, 1, '2027-06-01', '2027-09-15'] },
  { s: 'emirates-palace', name: 'Early Bird 10% - book 30 days ahead', code: 'EPAUH-EB10', bookBefore: 30, minNights: 2, disc: [[10, '2027-01-06', '2027-04-15']], blackout: ['2026-12-20', '2027-01-05', 'Festive Peak'] },
  { s: 'emirates-palace', name: 'Summer Stay 3 Pay 2', code: 'EPAUH-S3P2', minNights: 3, stayPay: [3, 1, '2027-06-01', '2027-09-15'] },
  { s: 'jumeirah-saadiyat', name: 'Summer Escape 25% off', code: 'JSAUH-SUM25', minNights: 2, disc: [[25, '2027-06-01', '2027-09-15']] },
  { s: 'atlantis-palm', name: 'Early Bird 20% - book 60 days ahead', code: 'ATP-EB20', bookBefore: 60, minNights: 3, disc: [[20, '2027-01-06', '2027-11-30']], blackout: ['2026-12-20', '2027-01-05', 'Festive Peak'] },
  { s: 'atlantis-palm', name: 'Long Stay 10% - 7 nights or more', code: 'ATP-LS10', minNights: 7, disc: [[10, '2026-12-01', '2027-11-30']], combinable: true },
  { s: 'address-downtown', name: 'Stay Longer 10% - 5 nights or more', code: 'ADD-SL10', minNights: 5, disc: [[10, '2027-01-06', '2027-11-30']] },
  { s: 'rove-downtown', name: 'Last Minute 10% - book within 7 days', code: 'ROV-LM10', bookWithin: 7, minNights: 1, disc: [[10, '2027-04-16', '2027-10-31']] },
  { s: 'arabian-dunes', name: 'Desert Safari group 10% - 6 guests or more', code: 'ADDS-GRP10', type: 'Desert Safari', minPax: 6, disc: [[10, '2026-12-01', '2027-11-30']] },
];
const types = Object.fromEntries((await list('/core/product/types')).map(t => [t.name, t.id]));
for (const p of P) {
  const sid = registry.supplier[p.s];
  const con = p.type ? contracts.find(c => c.supplierId === sid && c.serviceTypeId === types[p.type] && c.status === 2) : conOf(sid);
  if (!con) { console.log('!! no contract for', p.name); continue; }
  const have = await list(`/suppliers/${sid}/service-types/${con.serviceTypeId}/promotions`);
  let id = have.find(x => x.promotionName === p.name)?.id;
  if (!id) {
    const body = { supplierId: sid, serviceTypeId: con.serviceTypeId, promotionName: p.name, promotionCode: p.code, currencyId: registry.currency?.AED ?? 179, currencyCode: 'AED',
      hasDiscount: !!p.disc, hasStayPay: !!p.stayPay, hasMealUpgrade: false, hasServiceUpgrade: false, hasFoc: false, sellFrom: '2026-12-01', sellTo: '2027-11-30',
      bookBefore: p.bookBefore ?? 0, bookBeforeUnit: 0, bookWithinDays: p.bookWithin ?? null, validDays: ALL, minNights: p.minNights ?? 0, maxNights: 0,
      isCombinable: !!p.combinable, isCumulative: false, combinableWithIds: [], rateFor: 2, status: 0, isActive: true, remarks: null, contractIds: [con.id], productIds: [],
      blackouts: p.blackout ? [{ fromDate: p.blackout[0], toDate: p.blackout[1], reason: p.blackout[2], productIds: [] }] : [],
      discounts: (p.disc || []).map(([v, f, t], i) => ({ fromDate: f, toDate: t, marketId: null, supplierProductId: null, bookBefore: p.bookBefore ?? 0, sortOrder: i + 1, discountType: 0, discountValue: v, minPax: p.minPax ?? 0, maxPax: 0, mealPlanCode: null })),
      stayPays: p.stayPay ? [{ fromDate: p.stayPay[2], toDate: p.stayPay[3], marketId: null, supplierProductId: null, bookBefore: 0, sortOrder: 1, stayNights: p.stayPay[0], freeNights: p.stayPay[1], mealPlanCode: null }] : [],
      upgrades: [], focs: [] };
    const r = await api('POST', `/suppliers/${sid}/service-types/${con.serviceTypeId}/promotions`, body);
    if (!r.ok) continue;
    id = typeof r.json === 'number' ? r.json : r.json?.id; note('promotion', p.name, id);
  }
  const cur = (await api('GET', `/suppliers/services/promotions/${id}`)).json;
  if (cur.status !== 2) { await api('PUT', `/suppliers/services/promotions/${id}/status`, { status: 1 }); await api('PUT', `/suppliers/services/promotions/${id}/status`, { status: 2 }); }
  const fin = (await api('GET', `/suppliers/services/promotions/${id}`)).json;
  console.log(`-> promo ${id} ${fin.promotionName} status ${fin.status} disc ${fin.discounts?.length} staypay ${fin.stayPays?.length} blackout ${fin.blackouts?.length}`);
}
