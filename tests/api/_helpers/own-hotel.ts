import { expect, rows } from './api-fixtures';
import { DMC, REAL_NAMES } from './dmc-data';

/*
 * Our OWN test hotel on DMC (user decision 14 Dec 2026): every booking journey that moves money (supplier payment,
 * supplier refund) runs on this hotel only - never on the real suppliers (Rove Downtown, Atlantis ...).
 * It looks like a real boutique hotel and stays in DMC (Approved) with an approved contract, an allotment and a promotion.
 * ensureOwnHotel() finds every record by name and creates only what is missing, so it is safe to run again.
 */
export const HOTEL = {
  name: 'Bastakiya Courtyard Hotel',
  legal: 'Bastakiya Courtyard Hotel LLC',
  room: 'Courtyard Room',            // Single / Double / Twin / Triple, 8 rooms
  suite: 'Heritage Suite',           // Double / Family, 3 rooms
  contract: 'Bastakiya Courtyard Hotel 2026-27 Net',
  allotment: 'Bastakiya Courtyard Hotel 2026-27 Allotment',
  promo: 'Early Bird 10% - book 30 days ahead',
};
const ST = DMC.productType.Hotel;                 // 68
const RT = { Single: 48, Double: 49, Twin: 50, Triple: 51, Family: 52 };
const ALL = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
export const SEASONS = [
  { name: 'Early Winter', from: '2026-12-01', to: '2026-12-19', factor: 1, minNights: 0 },
  { name: 'Festive Peak', from: '2026-12-20', to: '2027-01-05', factor: 1.6, minNights: 3 },
  { name: 'Winter', from: '2027-01-06', to: '2027-04-15', factor: 1, minNights: 0 },
  { name: 'Shoulder', from: '2027-04-16', to: '2027-05-31', factor: 0.8, minNights: 0 },
  { name: 'Summer', from: '2027-06-01', to: '2027-09-15', factor: 0.55, minNights: 0 },
  { name: 'Autumn Shoulder', from: '2027-09-16', to: '2027-10-31', factor: 0.85, minNights: 0 },
  { name: 'Late Autumn', from: '2027-11-01', to: '2027-11-30', factor: 1.05, minNights: 0 },
];
/** cost per room per night (AED) of the Double room in a factor-1 season; other occupancies are a share of it */
export const BASE = { [HOTEL.room]: 400, [HOTEL.suite]: 750 };
export const OCC: Record<string, number> = { Single: 0.9, Double: 1, Twin: 1, Triple: 1.3, Family: 1.4 };
export const CHILD = { freeTo: 5, childFrom: 6, childTo: 11, child1: 60, child2: 90 };
export const EXTRA_BED = { adult: 120, child: 60 };
export const MEALS = { BB: [60, 30], HB: [130, 65] } as const;
export const CANCEL = [
  { daysFrom: 14, daysTo: 21, chargeType: 2, chargeValue: 1, isNoShow: false, remarks: '14-21 days before arrival: one night', sortOrder: 1 },
  { daysFrom: 7, daysTo: 13, chargeType: 0, chargeValue: 50, isNoShow: false, remarks: '7-13 days before arrival: 50%', sortOrder: 2 },
  { daysFrom: 0, daysTo: 6, chargeType: 0, chargeValue: 100, isNoShow: false, remarks: 'Within 6 days of arrival: 100%', sortOrder: 3 },
  { daysFrom: 0, daysTo: 0, chargeType: 0, chargeValue: 100, isNoShow: true, remarks: 'No-show: 100%', sortOrder: 4 },
];
export const ALLOT_UNITS = { [HOTEL.room]: 4, [HOTEL.suite]: 1 };
export const RELEASE_DAYS = 3;
export const PROMO = { pct: 10, bookBefore: 30, minNights: 2, from: '2027-01-06', to: '2027-04-15' };

export type OwnHotel = { supplier: number; room: number; suite: number; contract: number; allotment: number; promo: number };
const r2 = (n: number) => Math.round(n * 100) / 100;
/** the contract cost of one room-night (before tax) for a product / occupancy on a date */
export function nightCost(product: string, occ: string, date: string) {
  const s = SEASONS.find(x => date >= x.from && date <= x.to)!;
  return r2(BASE[product] * (OCC[occ] ?? 1) * s.factor);
}

async function must(r: any, what: string) { const t = await r.text(); expect(r.status(), `${what}: ${t.slice(0, 300)}`).toBeLessThan(300); try { return JSON.parse(t); } catch { return t; } }
const idOf = (j: any) => (typeof j === 'number' ? j : j?.id ?? j?.data?.id ?? (typeof j === 'string' && /^\d+$/.test(j) ? Number(j) : undefined));

let cache: Promise<OwnHotel> | undefined;
export function ensureOwnHotel(api: any): Promise<OwnHotel> { return (cache ??= build(api)); }

async function build(api: any): Promise<OwnHotel> {
  // ---- supplier (created On hold, approved once the products exist)
  const sups = () => api.get('/supplier/suppliers?page=1&pageSize=1000').then((r: any) => r.json()).then(rows);
  const base = { name: HOTEL.name, legalName: HOTEL.legal, productTypeIds: [ST], email: REAL_NAMES.email('reservations bastakiya courtyard'), phone: '+971 4 355 0142',
    cityId: DMC.city.Dubai, isActive: true, defaultCurrency: { currencyId: DMC.currency.AED, isDefault: true, paymentTerm: 1, paymentTermValue: 30, advanceType: 1, advanceValue: 0 } };
  let s = (await sups()).find((x: any) => x.name === HOTEL.name);
  if (!s) { await must(await api.raw('POST', '/supplier/suppliers', { data: { ...base, status: 2 } }), 'create supplier'); s = (await sups()).find((x: any) => x.name === HOTEL.name); }
  const supplier = s.id as number;
  // detail page: a real-looking heritage hotel in Al Fahidi
  const det = await (await api.get(`/suppliers/${supplier}`)).json();
  if (!det.starAccreditation) await must(await api.raw('PUT', `/suppliers/${supplier}`, { data: { ...det, address: 'Al Fahidi Historical District, Bur Dubai', latitude: 25.2637, longitude: 55.2995,
    starAccreditation: '4', checkInTime: '14:00:00', checkOutTime: '12:00:00', airportCode: 'DXB', airportDistanceKm: 9, cityCentreDistanceKm: 3, roomCount: 11,
    notes: 'Restored wind-tower courtyard house in Al Fahidi, a short walk from Dubai Creek and the abra station. Eleven rooms around a shaded courtyard, rooftop breakfast terrace.' } }), 'supplier detail');

  // ---- products (rooms with occupancies)
  const prods = async () => rows(await (await api.get(`/suppliers/${supplier}/products`)).json());
  const cats = rows(await (await api.get(`/suppliers/service-catalog?supplierId=${supplier}`)).json());
  const catId = cats.find((c: any) => (c.types ?? []).some((t: any) => t.id === ST))?.id ?? 1;
  const views = rows(await (await api.get('/core/product/viewtypes?Page=1&PageSize=200')).json()).filter((v: any) => v.isActive !== false);
  const view = (views.find((v: any) => /courtyard/i.test(v.name)) ?? views.find((v: any) => /city/i.test(v.name)) ?? views[0])?.id ?? null;
  const want: [string, number, string[]][] = [[HOTEL.room, 8, ['Single', 'Double', 'Twin', 'Triple']], [HOTEL.suite, 3, ['Double', 'Family']]];
  for (const [name, inventory, occ] of want) {
    if ((await prods()).some((p: any) => p.serviceName === name)) continue;
    await must(await api.raw('POST', `/suppliers/${supplier}/products`, { data: { id: 0, supplierId: supplier, serviceCategoryId: catId, serviceTypeId: ST, serviceName: name, cityId: DMC.city.Dubai,
      isActive: true, operatingDays: ALL, agePolicy: { includeInfant: true, infantFrom: 0, infantTo: 1, includeChild: true, childFrom: 2, childTo: 11, adultFrom: 12, adultTo: 99 },
      availableB2B: true, availableB2C: true, saleMode: 0, instantConfirmation: true, serviceOn: 'Room', inventory, viewTypeId: view, hasInternet: true,
      amenities: ['Air conditioning', 'Free Wi-Fi', 'Minibar', 'In-room safe', 'Flat-screen TV'], serviceDescriptionHtml: `<p>${name} - ${HOTEL.name}.</p>`,
      rooms: occ.map((o, i) => ({ id: 0, roomTypeId: (RT as any)[o], bedType: o, adults: o === 'Single' ? 1 : o === 'Triple' ? 3 : 2, children: o === 'Family' ? 2 : 0, infants: 0,
        total: o === 'Single' ? 1 : o === 'Triple' ? 3 : o === 'Family' ? 4 : 2, extraBed: o === 'Double' || o === 'Twin', rollBed: false, adultChildSharing: o === 'Double', isActive: true, sortOrder: i + 1 })) } }), `create product ${name}`);
  }
  const P = await prods();
  const room = P.find((p: any) => p.serviceName === HOTEL.room).id, suite = P.find((p: any) => p.serviceName === HOTEL.suite).id;

  // ---- approve the supplier (a contract of an On hold supplier cannot be approved)
  const cur = await (await api.get(`/supplier/suppliers/${supplier}`)).json();
  if (cur.status !== 1) await must(await api.raw('PUT', `/supplier/suppliers/${supplier}`, { data: { ...base, status: 1, code: cur.code, email: cur.email || base.email } }), 'approve supplier');

  // ---- contract
  const cons = rows(await (await api.get(`/suppliers/services/contracts?Page=1&PageSize=1000&SupplierId=${supplier}`)).json());
  let contract = cons.find((c: any) => c.contractName === HOTEL.contract)?.id as number | undefined;
  if (!contract) {
    const rates: any[] = [];
    for (const [name, pid] of [[HOTEL.room, room], [HOTEL.suite, suite]] as [string, number][]) {
      const occ = ((await (await api.get(`/suppliers/products/${pid}`)).json()).rooms || []).filter((o: any) => o.isActive !== false);
      for (const o of occ) for (const [i, se] of SEASONS.entries()) rates.push({ seasonName: se.name, fromDate: se.from, toDate: se.to, supplierProductId: pid, roomTypeId: o.roomTypeId,
        occupancyCode: o.bedType, occupancyName: o.bedType, costPrice: r2(BASE[name] * (OCC[o.bedType] ?? 1) * se.factor), markupType: 0, markupValue: 0, minPax: 0, maxPax: 0,
        minNights: se.minNights, maxNights: 0, validDays: ALL, sortOrder: i });
    }
    const body = { supplierId: supplier, serviceTypeId: ST, contractName: HOTEL.contract, contractCode: 'BCHDXB-2627', currencyId: DMC.currency.AED, currencyCode: 'AED', priority: 1, groupFrom: 0,
      validFrom: '2026-12-01', validTo: '2027-11-30', sellFrom: '2026-11-15', sellTo: '2027-11-30', bookBefore: 0, bookBeforeUnit: 0, stayDays: ALL, checkInDays: ALL,
      rateBasis: 0, checkInTime: '14:00:00', checkOutTime: '12:00:00', mealPlanCode: 'RO', mealPlanName: 'Room only', tourismFeePerNight: 15,
      hasCommission: false, commissionType: 0, commissionValue: 0, commissionDue: 2, commissionOnExtraBed: false, ratesIncludeTax: false, taxPercentage: 5, taxScheme: 0, rateFor: 2, singleMultiplier: 1,
      isSpecialRate: false, isTimeBased: false, isDatedOnly: false, isNoDates: false, isEventOnly: false, hasHeightPolicy: false, status: 0, isActive: true, marketIds: [],
      inclusion: 'Room only, Wi-Fi, welcome Arabic coffee and dates, daily housekeeping.', remarks: 'One child up to 5 years stays free using existing bedding.',
      termsAndConditions: '<p>Rates are net, non-commissionable and in UAE Dirham. 5% VAT is charged on top; the Dubai Tourism Dirham fee is paid at the hotel.</p>',
      rates, paxRates: [], cancellationPolicies: CANCEL,
      mealSupplements: Object.entries(MEALS).map(([c, [a, ch]], i) => ({ fromDate: '2026-12-01', toDate: '2027-11-30', supplierProductId: null, mealPlanCode: c, mealPlanName: c === 'BB' ? 'Bed and breakfast' : 'Half board', adultCost: a, childCost: ch, infantCost: 0, sortOrder: i })),
      otherSupplements: [{ fromDate: '2026-12-01', toDate: '2027-11-30', supplierProductId: null, extraBedAdultCost: EXTRA_BED.adult, childWithBedCost: EXTRA_BED.child, infantCost: 0, sortOrder: 0 }],
      childPolicies: [
        { fromDate: '2026-12-01', toDate: '2027-11-30', marketIds: [], supplierProductId: null, roomTypeId: null, mealPlanCode: null, ageFrom: 0, ageTo: CHILD.freeTo, isFree: true, freeCount: 1, child1Price: 0, child2Price: 0, minLengthOfStay: 0, sortOrder: 0 },
        { fromDate: '2026-12-01', toDate: '2027-11-30', marketIds: [], supplierProductId: null, roomTypeId: null, mealPlanCode: null, ageFrom: CHILD.childFrom, ageTo: CHILD.childTo, isFree: false, freeCount: 0, child1Price: CHILD.child1, child2Price: CHILD.child2, minLengthOfStay: 0, sortOrder: 1 }],
      paymentPolicies: [] };
    contract = idOf(await must(await api.raw('POST', `/suppliers/${supplier}/service-types/${ST}/contracts`, { data: body }), 'create contract'))
      ?? rows(await (await api.get(`/suppliers/services/contracts?Page=1&PageSize=1000&SupplierId=${supplier}`)).json()).find((c: any) => c.contractName === HOTEL.contract)?.id;
  }
  if ((await (await api.get(`/suppliers/services/contracts/${contract}`)).json()).status !== 2) {
    await must(await api.raw('PUT', `/suppliers/services/contracts/${contract}/status`, { data: { status: 1 } }), 'contract -> pending approval');
    await must(await api.raw('PUT', `/suppliers/services/contracts/${contract}/status`, { data: { status: 2 } }), 'contract -> approved');
  }

  // ---- allotment (4 Courtyard Rooms + 1 Suite a night, release 3 days before arrival)
  const als = rows(await (await api.get(`/suppliers/${supplier}/service-types/${ST}/allotments?Page=1&PageSize=50`)).json());
  let allotment = als.find((a: any) => a.allotmentName === HOTEL.allotment)?.id as number | undefined;
  if (!allotment) {
    const br = [{ supplierProductId: room, maxUnits: ALLOT_UNITS[HOTEL.room] }, { supplierProductId: suite, maxUnits: ALLOT_UNITS[HOTEL.suite] }];
    allotment = idOf(await must(await api.raw('POST', `/suppliers/${supplier}/service-types/${ST}/allotments`, { data: { supplierId: supplier, serviceTypeId: ST, allotmentName: HOTEL.allotment, allotmentCode: 'BCHDXB-ALT',
      allotmentType: 0, unitName: 'Room', supplierProductId: null, rooms: [{ supplierProductId: room, name: HOTEL.room, pooledUnits: 0, releaseDays: null, bookBefore: null }, { supplierProductId: suite, name: HOTEL.suite, pooledUnits: 0, releaseDays: null, bookBefore: null }],
      serviceContractId: contract, validFrom: '2026-12-01', validTo: '2027-11-30', isPooled: false, pooledUnits: 0, releaseDays: RELEASE_DAYS, autoRelease: true, notifyByEmail: false, isActive: true,
      remarks: `Guaranteed allotment, released ${RELEASE_DAYS} days before arrival.`,
      blocks: SEASONS.map(se => ({ fromDate: se.from, toDate: se.to, marketId: null, maxUnits: 5, rooms: br, bookBefore: 0, releaseDays: RELEASE_DAYS, isOnRequest: false, isBlocked: false })) } }), 'create allotment'))
      ?? rows(await (await api.get(`/suppliers/${supplier}/service-types/${ST}/allotments?Page=1&PageSize=50`)).json()).find((a: any) => a.allotmentName === HOTEL.allotment)?.id;
  }

  // ---- promotion: Early Bird 10%, book 30 days ahead, 2 nights or more, Winter 2027
  const prs = rows(await (await api.get(`/suppliers/${supplier}/service-types/${ST}/promotions?Page=1&PageSize=50`)).json());
  let promo = prs.find((p: any) => p.promotionName === HOTEL.promo)?.id as number | undefined;
  if (!promo) {
    promo = idOf(await must(await api.raw('POST', `/suppliers/${supplier}/service-types/${ST}/promotions`, { data: { supplierId: supplier, serviceTypeId: ST, promotionName: HOTEL.promo, promotionCode: 'BCH-EB10',
      currencyId: DMC.currency.AED, currencyCode: 'AED', hasDiscount: true, hasStayPay: false, hasMealUpgrade: false, hasServiceUpgrade: false, hasFoc: false, sellFrom: '2026-12-01', sellTo: '2027-11-30',
      bookBefore: PROMO.bookBefore, bookBeforeUnit: 0, bookWithinDays: null, validDays: ALL, minNights: PROMO.minNights, maxNights: 0, isCombinable: false, isCumulative: false, combinableWithIds: [],
      rateFor: 2, status: 0, isActive: true, remarks: null, contractIds: [contract], productIds: [], blackouts: [],
      discounts: [{ fromDate: PROMO.from, toDate: PROMO.to, marketId: null, supplierProductId: null, bookBefore: PROMO.bookBefore, sortOrder: 1, discountType: 0, discountValue: PROMO.pct, minPax: 0, maxPax: 0, mealPlanCode: null }],
      stayPays: [], upgrades: [], focs: [] } }), 'create promotion'))
      ?? rows(await (await api.get(`/suppliers/${supplier}/service-types/${ST}/promotions?Page=1&PageSize=50`)).json()).find((p: any) => p.promotionName === HOTEL.promo)?.id;
  }
  if ((await (await api.get(`/suppliers/services/promotions/${promo}`)).json()).status !== 2) {
    await must(await api.raw('PUT', `/suppliers/services/promotions/${promo}/status`, { data: { status: 1 } }), 'promotion -> pending');
    await must(await api.raw('PUT', `/suppliers/services/promotions/${promo}/status`, { data: { status: 2 } }), 'promotion -> approved');
  }
  return { supplier, room, suite, contract: contract!, allotment: allotment!, promo: promo! };
}
