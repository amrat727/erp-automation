// 8 Dec 2026 (WRITE, NEW company only): suppliers from data/real-company/suppliers.json with every detail:
// basic + finance (default currency, payment terms, branch, department), detail page (address, map, stars, check-in/out, airport, amenities,
// landmarks, themes, sales channels, restaurants, inclusions), contacts, addresses, bank account (valid AE IBAN), tax documents (VAT TRN),
// content (description in English), products (rooms with occupancies / transfer, tour, ticket, visa products), then Approved.
// Usage: node scripts/seed/seed-suppliers.mjs [key,key...]   Re-runnable: an existing supplier (same name) is updated, products/contacts are not duplicated.
import fs from 'fs';
import crypto from 'crypto';
import 'dotenv/config';
import { api, list, items, note } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/suppliers.json', 'utf-8'));
const only = process.argv[2] ? process.argv[2].split(',') : null;
// NEW_USER_EMAIL_DOMAIN holds the user's own mailbox (local@domain): every system email uses plus-addressing local+tag@domain, so it reaches the user only
const [LOCAL, DOMAIN] = String(process.env.NEW_USER_EMAIL_DOMAIN || '').replace(/^@/, '').split('@');
if (!LOCAL || !DOMAIN) throw new Error('NEW_USER_EMAIL_DOMAIN must be a mailbox like name@domain');
const mail = tag => LOCAL + '+' + tag + '@' + DOMAIN;
const by = (arr, k = 'name') => Object.fromEntries(arr.map(x => [x[k], x.id]));
const cur = by(await list('/core/application/currencies'), 'code');
const city = Object.fromEntries((await list('/core/region/cities')).map(c => [c.code, c]));
const types = by(await list('/core/product/types'));
const branch = by(await list('/core/accounts/branches'));
const dept = by(await list('/core/accounts/departments'));
const roles = by(await list('/core/application/contacttypes'));
const landmarks = by(await list('/core/region/landmarks'));
const amen = by(await list('/core/application/amenities'));
const themes = by(await list('/core/application/themes'));
const channels = by((await list('/core/application/sales-channels')).filter(c => c.isActive !== false));
const views = by(await list('/core/product/viewtypes'));
const roomTypes = Object.fromEntries((await list('/core/product/roomtypes')).map(r => [r.name, r]));
const langs = by(items((await api('GET', '/core/application/languages/active')).json));
const vat5 = (await list('/accounts/tax')).find(t => /UAE VAT 5%/.test(t.name))?.id;
const pick = (map, names) => (names || []).map(n => map[n]).filter(Boolean);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
// valid UAE IBAN: AE kk BBB AAAAAAAAAAAAAAAA (mod 97)
const iban = (bank, acct) => { const bban = bank + acct.padStart(16, '0'); const num = (bban + '1014' + '00').replace(/./g, c => c); let r = 0; for (const ch of num) r = (r * 10 + Number(ch)) % 97; return 'AE' + String(98 - r).padStart(2, '0') + bban; };
const acctNo = key => String([...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1e12, 7)).padStart(12, '0');

const existing = await list('/supplier/suppliers');
for (const s of D.suppliers.filter(s => !only || only.includes(s.key))) {
  console.log(`\n===== ${s.name}`);
  const c = city[s.city]; const email = mail(slug(s.key) + '.reservations');
  const base = { name: s.name, legalName: s.legalName, status: 2, productTypeIds: pick(types, s.types), email, phone: s.phone, isActive: true, cityId: c.id,
    defaultCurrency: { currencyId: cur[s.currency], isDefault: true, paymentTerm: 1, paymentTermValue: s.paymentDays, advanceType: 1, advanceValue: 0, advanceTerm: 0, branchId: branch[s.branch], departmentId: dept[s.department] } };
  let id = existing.find(x => x.name === s.name)?.id;
  if (!id) { const r = await api('POST', '/supplier/suppliers', base); id = r.json?.id ?? (await list('/supplier/suppliers')).find(x => x.name === s.name)?.id; }
  if (!id) { console.log('!! not created'); continue; }
  note('supplier', s.key, id);

  // detail page
  const det = (await api('GET', `/suppliers/${id}`)).json;
  const isHotel = s.types.some(t => ['Hotel', 'Resort', 'Hotel Apartment', 'Private Villa'].includes(t));
  const detail = { ...det, address: s.address, latitude: s.lat, longitude: s.lng, stateId: c.stateId, countryId: c.countryId,
    landmarkIds: pick(landmarks, s.landmarks), amenityIds: pick(amen, s.amenities), themeIds: pick(themes, s.themes), salesChannelIds: Object.values(channels),
    websiteUrl: s.website ?? null, inclusion: s.inclusion ?? null, exclusion: s.exclusion ?? null, notes: s.description,
    portalCanViewContracts: true, portalCanViewAllotments: true, portalCanViewPromotions: true, portalCanViewBookings: true, portalCanViewInvoices: true, portalCanViewRedemptions: !isHotel,
    isOnline: true };
  if (isHotel) Object.assign(detail, { starAccreditation: s.stars, checkInTime: s.checkIn, checkOutTime: s.checkOut, airportCode: s.airport, airportDistanceKm: s.airportKm, cityCentreDistanceKm: s.cityCentreKm,
    roomCount: s.rooms.reduce((a, r) => a + r.inventory, 0), interconnectingRoom: true, extraAdultAllowed: true, extraChildAllowed: true, extraBedMattress: true, smokingRoomsAvailable: false, driverGuideAccommodation: false,
    hotelFacilities: s.amenities, amenities: s.amenities, restaurants: (s.restaurants || []).map((x, i) => ({ id: (det.restaurants || [])[i]?.id ?? crypto.randomUUID(), name: x.name, coverCount: 120, vegPreference: 0, cuisineType: x.cuisine })) });
  await api('PUT', `/suppliers/${id}`, detail);

  // contacts
  const haveC = items((await api('GET', `/suppliers/${id}/contacts`)).json).map(x => x.email);
  for (const k of s.contacts) {
    const e = mail(slug(s.key) + '.' + slug(k.name)); if (haveC.includes(e)) continue;
    const ph = s.phone.replace(/\d{4}$/, String(1000 + Math.floor(Math.random() * 8999)));
    await api('POST', `/suppliers/${id}/contacts`, { id: 0, supplierId: id, contactTypeId: roles[k.role], name: k.name, designation: k.designation, department: k.department, email: e, phone: ph, mobile: '+971 5' + (Math.floor(Math.random() * 9e7) + 1e7).toString().replace(/^(\d)(\d{3})(\d{4})$/, '$1 $2 $3'), fax: null, isPrimaryContact: !!k.primary, isActive: true });
  }
  // addresses (1 + 2)
  for (const t of [1, 2]) await api('PUT', `/supplier/suppliers/${id}/addresses`, { addressType: t, addressLine1: s.address, addressLine2: null, addressLine3: null, postalCode: 'P.O. Box ' + s.postalCode, countryId: c.countryId, stateId: c.stateId, cityId: c.id, phone: s.phone, email: t === 1 ? email : mail(slug(s.key) + '.accounts'), fax: null });
  // bank on the default currency
  const curs = items((await api('GET', `/supplier/suppliers/${id}/currencies`)).json);
  const sc = curs.find(x => x.currencyId === cur[s.currency]) || curs[0];
  if (sc) { const acct = acctNo(s.key); await api('PUT', `/supplier/suppliers/currencies/${sc.supplierCurrencyId}/bank`, { payTo: s.legalName, banker: s.bank.banker, accountNumber: acct, ibanIfsc: iban(s.bank.bankCode, acct), swiftCode: s.bank.swift, sortCode: null }); }
  else console.log('!! no supplier currency row', JSON.stringify(curs).slice(0, 200));
  // tax documents
  await api('PUT', `/supplier/suppliers/${id}/documents`, { pan: null, panFileUrl: null, tan: null, tanFileUrl: null, vat: s.trn, vatFileUrl: null, defaultTaxId: vat5 ?? null, stock: false, brochureSupport: false });
  // content
  const cont = (await api('GET', `/suppliers/${id}/content`)).json || {};
  await api('PUT', `/suppliers/${id}/content`, { ...cont, supplierId: id, isOverride: false, isOnline: true, propertyCategory: isHotel ? (s.types[0]) : null, nationalRating: isHotel ? s.stars : null,
    location: s.address + (s.landmarks ? '. Near ' + s.landmarks.join(', ') : ''), policy: isHotel ? `Check-in from ${s.checkIn.slice(0, 5)}, check-out by ${s.checkOut.slice(0, 5)}. Photo ID or passport required at check-in. A refundable security deposit may be taken.` : 'Free cancellation up to 24 hours before the service; no-show is charged in full.',
    mandatoryFees: isHotel ? (s.city === 'DXB' ? 'Dubai Tourism Dirham fee per room per night, paid at the hotel.' : 'Abu Dhabi tourism fee and municipality fee, paid at the hotel.') : null,
    amenities: s.amenities ? s.amenities.join(', ') + '.' : null,
    businessAmenities: isHotel ? (s.amenities.includes('Meeting Rooms') || s.amenities.includes('Business Centre') ? 'Meeting and event rooms, business centre services, high-speed Wi-Fi throughout.' : 'High-speed Wi-Fi throughout; work desk in every room.') : null,
    room: isHotel ? s.rooms.map(r => `${r.name} (${r.view}): sleeps ${r.occupancies.join(' / ')}`).join('. ') + '. All rooms have air conditioning, Wi-Fi, safe and flat-screen TV.' : null,
    dining: isHotel ? (s.restaurants || []).map(r => `${r.name} - ${r.cuisine}`).join('; ') + '. In-room dining available.' : null,
    recreation: isHotel ? ['Swimming Pool', 'Beach Access', 'Fitness Centre', 'Childcare'].filter(a => s.amenities.includes(a)).join(', ') + '.' : null,
    spa: isHotel && s.amenities.includes('Spa') ? 'Full-service spa with massage and treatment rooms; booking in advance recommended.' : null,
    attraction: s.landmarks ? 'Nearby: ' + s.landmarks.join(', ') + '.' : null,
    whatToExpect: isHotel ? null : s.description,
    instructions: isHotel ? 'Guests must present the hotel voucher and a passport or Emirates ID at check-in. Names must match the booking.' : 'Show the e-voucher on your phone; be ready at the hotel lobby 15 minutes before the pick-up time.',
    specialInstructions: isHotel ? 'Early check-in and late check-out on request, subject to availability. Special requests are not guaranteed.' : 'Hotel pick-up times are confirmed the evening before the service.',
    fees: isHotel ? 'Extra bed, early check-in and late check-out are charged locally unless included in the booking.' : null,
    renovation: null,
    descriptions: [{ id: 0, languageId: langs.English, languageName: 'English', description: s.description, sortOrder: 1 }], images: cont.images || [] });

  // products
  const cats = (await api('GET', `/suppliers/${id}/service-categories`)).json || [];
  const catOf = tName => cats.find(k => (k.serviceTypes || []).some(t => t.name === tName));
  const haveP = items((await api('GET', `/suppliers/${id}/products`)).json).map(p => p.serviceName);
  const week = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
  const age = { includeInfant: true, infantFrom: 0, infantTo: 1, includeChild: true, childFrom: 2, childTo: 11, adultFrom: 12, adultTo: 99 };
  const prods = isHotel ? s.rooms.map(r => ({ type: s.types[0], ...r })) : s.products;
  for (const p of prods) {
    if (haveP.includes(p.name)) continue;
    const k = catOf(p.type); const st = k?.serviceTypes.find(t => t.name === p.type);
    if (!st) { console.log('!! no service type', p.type, JSON.stringify(cats).slice(0, 200)); continue; }
    const body = { id: 0, supplierId: id, serviceCategoryId: k.id, serviceTypeId: st.id, serviceName: p.name, cityId: p.city ? city[p.city].id : c.id, isActive: true, operatingDays: week, agePolicy: age,
      availableB2B: true, availableB2C: true, saleMode: 0, instantConfirmation: true, serviceDescriptionHtml: `<p>${p.name} - ${s.name}.</p>` };
    if (isHotel) Object.assign(body, { serviceOn: 'Room', inventory: p.inventory, viewTypeId: views[p.view] ?? null, hasInternet: true, amenities: ['Air conditioning', 'Free Wi-Fi', 'Minibar', 'In-room safe', 'Flat-screen TV'],
      rooms: p.occupancies.map((o, i) => { const rt = roomTypes[o]; return { id: 0, roomTypeId: rt.id, bedType: o.startsWith('Family') ? 'Family' : o, adults: rt.defaultAdults, children: rt.defaultChildren ?? 0, infants: 0, total: rt.defaultTotal, extraBed: !!rt.defaultExtraBed, rollBed: false, adultChildSharing: !!rt.defaultAdultChildSharing, isActive: true, sortOrder: i + 1 }; }) });
    else Object.assign(body, { serviceOn: /Private|Inter-city|Chauffeur/.test(p.type) ? 'Unit' : 'Pax', maxCapacity: p.capacity, isSic: /Seat in Coach|City Tour|Dhow/.test(p.name), sicName: /Seat in Coach|City Tour|Dhow/.test(p.name) ? (/Dhow/.test(p.name) ? 'Shared dhow - Dubai Marina' : /Coach/.test(p.name) ? 'Shared airport coach - DXB' : 'Shared coach tour') : null, isChauffeur: /Transfer|Chauffeur/.test(p.type), hasInternet: false });
    await api('POST', `/suppliers/${id}/products`, body);
  }
  // approve
  const cur2 = (await api('GET', `/supplier/suppliers/${id}`)).json;
  if (cur2?.status !== 1) await api('PUT', `/supplier/suppliers/${id}`, { ...base, status: 1, code: cur2?.code, email: cur2?.email || email });
  const fin = (await api('GET', `/suppliers/${id}`)).json;
  console.log(`-> ${fin.code} ${fin.name} status ${fin.status} stars ${fin.starAccreditation ?? '-'} landmarks ${fin.landmarkIds?.length} amenities ${fin.amenityIds?.length} products ${items((await api('GET', `/suppliers/${id}/products`)).json).length}`);
}
