// 8 Dec 2026 (WRITE, NEW company only): net contracts for every DMC supplier from data/real-company/contracts.json,
// then Draft -> Pending approval -> Approved. Re-runnable: a contract with the same name is updated, not duplicated.
// Usage: node scripts/seed/seed-contracts.mjs [key,key...] [--no-approve]
import fs from 'fs';
import { api, list, items, note, registry } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/contracts.json', 'utf-8'));
const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2].split(',') : null;
const approve = !process.argv.includes('--no-approve');
const ALL = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
const AED = (await list('/core/application/currencies').catch(() => [])).find?.(c => c.code === 'AED')?.id ?? registry.currency?.AED ?? 179;
const types = Object.fromEntries((await list('/core/product/types')).map(t => [t.name, t.id]));
// price of an occupancy against the double-room price
const OCC = { Single: 0.95, Double: 1, Twin: 1, Triple: 1.25, Family: 1.35 };
const r2 = n => Math.round(n * 100) / 100;
const existing = await list('/suppliers/services/contracts');

const common = (supplierId, serviceTypeId, c) => ({
  supplierId, serviceTypeId, contractName: c.name, contractCode: c.code, currencyId: AED, currencyCode: 'AED', priority: 1, groupFrom: 0,
  validFrom: D.validFrom, validTo: D.validTo, sellFrom: D.sellFrom, sellTo: D.validTo, bookBefore: 0, bookBeforeUnit: 0,
  stayDays: ALL, checkInDays: ALL, hasCommission: false, commissionType: 0, commissionValue: 0, commissionDue: 2, commissionOnExtraBed: false,
  ratesIncludeTax: false, taxPercentage: 5, taxScheme: 0, rateFor: 2, singleMultiplier: 1, isSpecialRate: false, isTimeBased: false, isDatedOnly: false,
  isNoDates: false, isEventOnly: false, hasHeightPolicy: false, status: 0, isActive: true, marketIds: [], inclusion: c.inclusion, remarks: c.remarks ?? null,
  termsAndConditions: '<p>Rates are net, non-commissionable and in UAE Dirham. 5% VAT is charged on top; government tourism fees are shown separately.</p><p>Guests must show a valid passport or Emirates ID at check-in or pick-up.</p>',
  rates: [], paxRates: [], cancellationPolicies: [], mealSupplements: [], otherSupplements: [], childPolicies: [], paymentPolicies: [],
});
const hotelCancel = [
  { daysFrom: 14, daysTo: 21, chargeType: 2, chargeValue: 1, isNoShow: false, remarks: '14-21 days before arrival: one night', sortOrder: 1 },
  { daysFrom: 7, daysTo: 13, chargeType: 0, chargeValue: 50, isNoShow: false, remarks: '7-13 days before arrival', sortOrder: 2 },
  { daysFrom: 0, daysTo: 6, chargeType: 0, chargeValue: 100, isNoShow: false, remarks: 'Within 6 days of arrival', sortOrder: 3 },
  { daysFrom: 0, daysTo: 0, chargeType: 0, chargeValue: 100, isNoShow: true, remarks: 'No-show', sortOrder: 4 },
];
const serviceCancel = [
  { daysFrom: 2, daysTo: 3, chargeType: 0, chargeValue: 50, isNoShow: false, remarks: '48-72 hours before the service', sortOrder: 1 },
  { daysFrom: 0, daysTo: 1, chargeType: 0, chargeValue: 100, isNoShow: false, remarks: 'Within 24 hours of the service', sortOrder: 2 },
  { daysFrom: 0, daysTo: 0, chargeType: 0, chargeValue: 100, isNoShow: true, remarks: 'No-show', sortOrder: 3 },
];
const visaCancel = [{ daysFrom: 0, daysTo: 365, chargeType: 0, chargeValue: 100, isNoShow: false, remarks: 'Non-refundable once the application is submitted to immigration', sortOrder: 1 }];

async function save(body) {
  const hit = existing.find(x => x.contractName === body.contractName && x.supplierId === body.supplierId);
  let id;
  if (hit) {
    const cur = (await api('GET', `/suppliers/services/contracts/${hit.id}`)).json;
    if (cur.status === 2) { console.log(`= ${body.contractName} already Approved (id ${hit.id}), left as it is`); return hit.id; }
    const r = await api('PUT', `/suppliers/services/contracts/${hit.id}`, { ...body, id: hit.id, rowVersion: cur.rowVersion, status: cur.status });
    if (!r.ok) return null; id = hit.id;
  } else {
    const r = await api('POST', `/suppliers/${body.supplierId}/service-types/${body.serviceTypeId}/contracts`, body);
    if (!r.ok) { console.log(`   !! ${body.contractName} NOT created`); return null; }
    id = typeof r.json === 'number' ? r.json : r.json?.id;
  }
  note('contract', body.contractName, id);
  if (approve) { await api('PUT', `/suppliers/services/contracts/${id}/status`, { status: 1 }); await api('PUT', `/suppliers/services/contracts/${id}/status`, { status: 2 }); }
  const fin = (await api('GET', `/suppliers/services/contracts/${id}`)).json;
  console.log(`-> ${id} ${fin.contractName} status ${fin.status} rates ${fin.rates?.length} pax ${fin.paxRates?.length} meal ${fin.mealSupplements?.length} child ${fin.childPolicies?.length} cancel ${fin.cancellationPolicies?.length}`);
  return id;
}

// ---- hotels: one rate per room per season, priced per room per night
for (const [key, h] of Object.entries(D.hotels)) {
  if (only && !only.includes(key)) continue;
  const sid = registry.supplier[key];
  const prods = items((await api('GET', `/suppliers/${sid}/products`)).json);
  const st = (await api('GET', `/suppliers/products/${prods[0].id}`)).json.serviceTypeId;
  const meals = (await api('GET', `/suppliers/${sid}/service-types/${st}/meal-plans`)).json || [];
  const mealName = code => meals.find(m => m.code === code)?.name;
  const body = common(sid, st, h);
  Object.assign(body, { rateBasis: 0, checkInTime: '15:00:00', checkOutTime: '12:00:00', tourismFeePerNight: h.tourismFee });
  if (mealName(h.meal)) Object.assign(body, { mealPlanCode: h.meal, mealPlanName: mealName(h.meal) });
  else console.log(`   (no meal plan "${h.meal}" for service type ${st} - see KAN-235)`);
  for (const [room, base] of Object.entries(h.rooms)) {
    const p = prods.find(x => x.serviceName === room); if (!p) { console.log('   !! no room', room); continue; }
    // every occupancy of the room (Single / Double / Twin / Family...) needs a price in every season, else the contract cannot be approved
    const occ = ((await api('GET', `/suppliers/products/${p.id}`)).json.rooms || []).filter(o => o.isActive !== false);
    for (const o of occ) for (const [i, s] of D.seasons.entries()) body.rates.push({ seasonName: s.name, fromDate: s.from, toDate: s.to, supplierProductId: p.id, roomTypeId: o.roomTypeId,
      occupancyCode: o.bedType, occupancyName: o.bedType, costPrice: r2(base * (OCC[o.bedType] ?? 1) * s.factor), markupType: 0, markupValue: 0, minPax: 0, maxPax: 0,
      minNights: s.minNights, maxNights: 0, validDays: ALL, sortOrder: i });
  }
  const supp = [['BB', h.bb], ['HB', h.hb], ['FB', h.fb]].filter(([c, v]) => v && mealName(c));
  body.mealSupplements = supp.map(([c, [a, ch]], i) => ({ fromDate: D.validFrom, toDate: D.validTo, supplierProductId: null, mealPlanCode: c, mealPlanName: mealName(c), adultCost: a, childCost: ch, infantCost: 0, sortOrder: i }));
  body.otherSupplements = [{ fromDate: D.validFrom, toDate: D.validTo, supplierProductId: null, extraBedAdultCost: h.extraBed[0], childWithBedCost: h.extraBed[1], infantCost: 0, sortOrder: 0 }];
  body.childPolicies = h.child.map(([f, t, free, n, c1, c2], i) => ({ fromDate: D.validFrom, toDate: D.validTo, marketIds: [], supplierProductId: null, roomTypeId: null, mealPlanCode: null, ageFrom: f, ageTo: t, isFree: free, freeCount: n, child1Price: c1, child2Price: c2, minLengthOfStay: 0, sortOrder: i }));
  body.cancellationPolicies = hotelCancel;
  await save(body);
}

// ---- transfers, tours, tickets, visas
for (const c of D.services) {
  if (only && !only.includes(c.supplier)) continue;
  const sid = registry.supplier[c.supplier], st = types[c.type];
  const prods = items((await api('GET', `/suppliers/${sid}/products`)).json);
  const body = common(sid, st, c);
  body.rateBasis = c.basis;
  if (c.unit) for (const [name, price] of Object.entries(c.unit)) {
    const p = prods.find(x => x.serviceName === name); if (!p) { console.log('   !! no product', name); continue; }
    for (const [i, s] of D.seasons.entries()) body.rates.push({ seasonName: s.name, fromDate: s.from, toDate: s.to, supplierProductId: p.id, costPrice: r2(price * (s.name === 'Festive Peak' ? 1.2 : 1)), markupType: 0, markupValue: 0, minPax: 0, maxPax: 0, minNights: 0, maxNights: 0, validDays: ALL, sortOrder: i });
  }
  if (c.pax) for (const [name, [a, ch, inf]] of Object.entries(c.pax)) {
    const p = prods.find(x => x.serviceName === name); if (!p) { console.log('   !! no product', name); continue; }
    body.paxRates.push({ fromDate: D.validFrom, toDate: D.validTo, seasonName: 'All year', supplierProductId: p.id, paxFrom: 1, paxTo: 99, adultCost: a, childCost: ch, infantCost: inf, validDays: ALL, sortOrder: body.paxRates.length });
  }
  body.cancellationPolicies = c.type === 'UAE Tourist Visa' ? visaCancel : serviceCancel;
  if (c.type === 'UAE Tourist Visa') body.taxPercentage = 0;
  await save(body);
}
