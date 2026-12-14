// 14 Dec 2026 (WRITE, DMC, user asked: "create one supplier, upload the supplier content and every other detail, select all service types
// he will sell; other data I will create myself"). ONE fictional ground-handling supplier in Dubai with every supplier-level detail:
// basic + finance, all service types a Dubai ground handler sells, detail page (address, map, landmarks, themes, amenities, sales channels,
// inclusions, supplier-portal view rights), 4 uploaded documents (factsheet, fire / health safety, compliance), contacts, both addresses,
// bank account (valid AE IBAN), VAT TRN + certificate, content (EN + AR descriptions, all text sections) and uploaded photos, then Approved.
// NO products / contracts / rates: the user creates those. Re-runnable: an existing supplier with the same name is updated, not duplicated.
// Usage: SESSION_FILE=playwright/.auth/session.json node scripts/seed/seed-supplier-arabian-oryx.mjs
import fs from 'fs';
import path from 'path';
import 'dotenv/config';
import { chromium } from '@playwright/test';
import { api, list, items, note, BASE } from './seed-lib.mjs';

const S = JSON.parse(fs.readFileSync(process.env.SESSION_FILE || 'playwright/.auth/session.json', 'utf-8'));
const TOKEN = String(S.token || '').replace(/^"|"$/g, '');
const [LOCAL, DOMAIN] = String(process.env.NEW_USER_EMAIL_DOMAIN || '').replace(/^@/, '').split('@');
if (!LOCAL || !DOMAIN) throw new Error('NEW_USER_EMAIL_DOMAIN must be a mailbox like name@domain');
const mail = tag => `${LOCAL}+oryx.${tag}@${DOMAIN}`;   // every system mail reaches the user's own inbox only

const SUP = {
  name: 'Arabian Oryx Tourism LLC', legalName: 'Arabian Oryx Tourism L.L.C.', city: 'DXB', currency: 'AED', paymentDays: 15,
  branch: 'Dubai Head Office', department: 'Ground Handling', phone: '+971 4 557 2190', website: 'https://www.arabianoryxtourism.ae',
  address: 'Office 1408, Prime Tower, Business Bay, Dubai', postalCode: '118920', lat: 25.1857, lng: 55.2793,
  types: ['City Tour', 'Desert Safari', 'Theme Park', 'Attraction Ticket', 'Water Activity', 'Cultural Experience', 'Private Transfer',
    'Shared Transfer', 'Inter-city Transfer', 'Chauffeur Driven', 'Dhow Cruise', 'Dinner Cruise', 'UAE Tourist Visa'],
  landmarks: ['Burj Khalifa', 'The Dubai Mall', 'Dubai Marina', 'Palm Jumeirah', 'Dubai International Airport (DXB)', 'Dubai Frame', 'Global Village',
    'Dubai Creek Harbour', 'Dubai Miracle Garden & Butterfly Garden', 'Sheikh Zayed Grand Mosque', 'Louvre Abu Dhabi', 'Ferrari World Abu Dhabi'],
  themes: ['Adventure', 'Desert', 'Family', 'Heritage', 'City Break', 'Cruise', 'Culinary', 'Desert Glamping & Stargazing', 'Shopping'],
  amenities: ['Air Conditioning', 'Free Wi-Fi', 'Airport Shuttle', 'Wheelchair Accessible', 'Luggage Storage', 'Concierge'],
  inclusion: 'Hotel pick-up and drop-off in Dubai (Deira to Dubai Marina) on shared tours, air-conditioned vehicles, licensed English / Arabic / Hindi-speaking guides, bottled water, all entrance fees named in the itinerary.',
  exclusion: 'Pick-up outside Dubai city limits (surcharge), tips, personal expenses, optional activities (quad bike, sand-boarding upgrades), photos and videos sold on site.',
  bank: { banker: 'Emirates NBD Bank PJSC', bankCode: '260', swift: 'EBILAEAD', account: '101457826301' },
  trn: '100562318700003', tradeLicence: '1047823',
  contacts: [
    { name: 'Priyanka Nair', role: 'Reservations Manager', designation: 'Reservations Manager', department: 'Reservations', primary: true },
    { name: 'Omar Al Hashimi', role: 'Operations', designation: 'Head of Operations', department: 'Operations' },
    { name: 'Yousef Haddad', role: 'General Manager', designation: 'General Manager', department: 'Management' },
    { name: 'Daniel Costa', role: 'Sales', designation: 'Business Development Manager', department: 'Sales' },
    { name: 'Fatima Rahman', role: 'Accounts', designation: 'Accounts Payable Executive', department: 'Finance' },
    { name: 'Imran Qureshi', role: 'Operations', designation: 'Senior Transport Coordinator', department: 'Fleet & Transfers' },
  ],
  descriptionEn: 'Arabian Oryx Tourism is a Dubai ground handler founded in 2011, operating from Business Bay with its own fleet of 60 vehicles (sedans, 7-seat vans, 14 and 35-seat coaches and Land Cruisers for the desert). It runs daily shared and private city tours of Dubai and Abu Dhabi, evening and overnight desert safaris with its own camp in Al Lahbab, dhow dinner cruises on Dubai Creek and Dubai Marina, airport and inter-city transfers across the seven emirates, theme-park and attraction tickets, water activities and UAE tourist visas. Reservations work 24/7 and confirm most services instantly.',
  descriptionAr: 'أرابيان أوريكس للسياحة شركة خدمات أرضية في دبي تأسست عام 2011، مقرها الخليج التجاري، وتملك أسطولاً من 60 مركبة. تقدم جولات المدينة في دبي وأبوظبي، رحلات السفاري الصحراوية مع مخيم خاص في اللهباب، رحلات العشاء على متن الداو في خور دبي ومرسى دبي، التنقلات من وإلى المطار وبين الإمارات، تذاكر المتنزهات والمعالم، الأنشطة المائية وتأشيرات السياحة لدولة الإمارات. قسم الحجوزات يعمل على مدار الساعة.',
  photos: [   // [file in data/real-company/photos/final, caption]
    ['safari_1', 'Camel ride at the Al Lahbab desert camp'], ['camel_3', 'Sunset camel trek in the dunes'], ['dhow_3', 'Traditional wooden dhow used for creek dinner cruises'],
    ['dhow_4', 'Dhow cruise departure jetty'], ['citybus_3', 'Hop-on city sightseeing coach'], ['mosque_1', 'Mosque visit on the Abu Dhabi city tour'],
    ['van3_1', '7-seat van for private airport transfers'], ['sedan3_5', 'Executive sedan for chauffeur service'], ['coach_3', '35-seat coach for groups and shared transfers'],
    ['coaster_4', 'Theme-park tickets: Dubai and Abu Dhabi parks'], ['deck_1', 'Observation-deck attraction tickets'], ['passport_2', 'UAE tourist visa processing'],
  ],
};

const by = (arr, k = 'name') => Object.fromEntries(arr.filter(x => x.isActive !== false).map(x => [x[k], x.id]));   // deactivated masters are refused
const pick = (map, names) => names.map(n => { if (!map[n]) console.log('   !! not found in masters:', n); return map[n]; }).filter(Boolean);
const iban = (bank, acct) => { const bban = bank + acct.padStart(16, '0'); let r = 0; for (const ch of bban + '101400') r = (r * 10 + Number(ch)) % 97; return 'AE' + String(98 - r).padStart(2, '0') + bban; };
async function upload(id, kind, file, type) {
  const fd = new FormData(); fd.append('file', new Blob([fs.readFileSync(file)], { type }), path.basename(file));
  const r = await fetch(`${BASE}/supplier/suppliers/${id}/${kind}/upload`, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: fd });
  const j = await r.json().catch(() => ({})); console.log(`UPLOAD ${kind} ${path.basename(file)} -> ${r.status} ${j.url || ''}`);
  if (!r.ok || !j.url) throw new Error('upload failed ' + file); return j.url;
}

// ---------- the 5 PDF documents (company's own documents, written here) ----------
const OUT = 'data/real-company/docs/arabian-oryx'; fs.mkdirSync(OUT, { recursive: true });
const page = (title, body) => `<html><head><style>body{font-family:Arial;margin:48px;color:#222;font-size:13px;line-height:1.55}h1{color:#8a5a19;font-size:22px;margin:0}
.hd{border-bottom:3px solid #c8963e;padding-bottom:10px;margin-bottom:22px}.sm{color:#666;font-size:11px}table{border-collapse:collapse;width:100%;margin:10px 0}
td,th{border:1px solid #ccc;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f6efe3;width:34%}.ft{position:fixed;bottom:30px;left:48px;right:48px;font-size:10px;color:#888;border-top:1px solid #ddd;padding-top:6px}</style></head>
<body><div class="hd"><h1>Arabian Oryx Tourism L.L.C.</h1><div class="sm">Office 1408, Prime Tower, Business Bay, P.O. Box 118920, Dubai, UAE · +971 4 557 2190 · TRN ${SUP.trn}</div></div>
<h2>${title}</h2>${body}<div class="ft">Arabian Oryx Tourism L.L.C. · Trade licence ${SUP.tradeLicence} · Issued 01 Dec 2026 · Page 1 of 1</div></body></html>`;
const DOCS = {
  factsheet: ['Company Factsheet 2026-27', `<table><tr><th>Founded</th><td>2011, Dubai</td></tr><tr><th>Licence activities</th><td>Inbound tour operator, tourist transport, desert safari, tourist visa services</td></tr>
<tr><th>Fleet</th><td>22 sedans and executive cars, 14 seven-seat vans, 8 fourteen-seat buses, 6 thirty-five-seat coaches, 10 Toyota Land Cruisers</td></tr>
<tr><th>Services</th><td>${SUP.types.join(', ')}</td></tr><tr><th>Desert camp</th><td>Al Lahbab, 45 minutes from Downtown Dubai, capacity 400 guests</td></tr>
<tr><th>Guides</th><td>18 licensed guides: English, Arabic, Hindi, Russian, German</td></tr><tr><th>Reservations</th><td>24/7 · reservations desk +971 4 557 2190</td></tr>
<tr><th>Payment terms</th><td>15 days after invoice, AED</td></tr><tr><th>Insurance</th><td>Public liability AED 5,000,000; passenger cover on all vehicles</td></tr></table>`],
  'fire-safety': ['Fire & Life Safety Statement', `<p>The Al Lahbab desert camp and the Business Bay office are inspected every year. Last inspection: 18 Oct 2026, valid until 17 Oct 2027.</p>
<table><tr><th>Fire extinguishers</th><td>32 units at the camp (CO2 and dry powder), serviced Sep 2026</td></tr><tr><th>Assembly points</th><td>2 marked points at the camp, 1 at the office</td></tr>
<tr><th>Staff training</th><td>All camp staff trained in fire response; 6 certified fire wardens</td></tr><tr><th>Cooking areas</th><td>BBQ and kitchen with fire blankets and suppression system</td></tr></table>`],
  'health-safety': ['Health & Safety Policy', `<p>We keep guests, drivers and guides safe on every service.</p><ul><li>Desert drivers hold a desert-driving permit and at least 5 years of dune experience; vehicles carry roll cages, first-aid kits and satellite tracking.</li>
<li>Every coach and van is serviced every 10,000 km and inspected before each shift.</li><li>Food at the camp is prepared under a food-safety plan; kitchen staff hold food-handler cards.</li>
<li>Dhow cruises carry life jackets for every guest, including child sizes.</li><li>Incidents are reported to Operations within 1 hour and reviewed weekly.</li></ul>`],
  compliance: ['Compliance Summary', `<table><tr><th>Trade licence</th><td>No. ${SUP.tradeLicence}, valid until 30 Nov 2027</td></tr><tr><th>VAT registration</th><td>TRN ${SUP.trn}, standard rate 5%</td></tr>
<tr><th>Tour operator classification</th><td>Inbound tour operator, renewed Nov 2026</td></tr><tr><th>Vehicle permits</th><td>Tourist transport permits for the full fleet, renewed annually</td></tr>
<tr><th>Data protection</th><td>Guest passport data kept for visa processing only and deleted after 90 days</td></tr></table>`],
  'vat-certificate': ['VAT Registration Details', `<table><tr><th>Legal name</th><td>Arabian Oryx Tourism L.L.C.</td></tr><tr><th>Tax registration number</th><td>${SUP.trn}</td></tr>
<tr><th>Effective date</th><td>01 Jan 2018</td></tr><tr><th>Address</th><td>Office 1408, Prime Tower, Business Bay, Dubai</td></tr><tr><th>Tax period</th><td>Quarterly</td></tr></table>`],
};
const browser = await chromium.launch(); const pg = await browser.newPage();
for (const [k, [t, b]] of Object.entries(DOCS)) { await pg.setContent(page(t, b)); await pg.pdf({ path: `${OUT}/${k}.pdf`, format: 'A4' }); }
await browser.close();

// ---------- masters ----------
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
const langs = by(items((await api('GET', '/core/application/languages/active')).json));
const vat5 = (await list('/accounts/tax')).find(t => /UAE VAT 5%/.test(t.name))?.id;
const c = city[SUP.city];

// ---------- create (or reuse) ----------
const base = { name: SUP.name, legalName: SUP.legalName, status: 2, productTypeIds: pick(types, SUP.types), email: mail('reservations'), phone: SUP.phone, isActive: true, cityId: c.id,
  defaultCurrency: { currencyId: cur[SUP.currency], isDefault: true, paymentTerm: 1, paymentTermValue: SUP.paymentDays, advanceType: 1, advanceValue: 0, advanceTerm: 0, branchId: branch[SUP.branch], departmentId: dept[SUP.department] } };
let id = (await list('/supplier/suppliers')).find(x => x.name === SUP.name)?.id;
if (!id) { const r = await api('POST', '/supplier/suppliers', base); id = r.json?.id ?? (await list('/supplier/suppliers')).find(x => x.name === SUP.name)?.id; }
if (!id) throw new Error('supplier not created');
note('supplier', 'arabian-oryx', id);

// ---------- documents + photos ----------
const doc = {}; for (const k of Object.keys(DOCS)) doc[k] = await upload(id, 'documents', `${OUT}/${k}.pdf`, 'application/pdf');
const imgs = [];
for (const [i, [k, cap]] of SUP.photos.entries()) imgs.push({ url: await upload(id, 'images', `data/real-company/photos/final/${k}.jpg`, 'image/jpeg'), fileName: `arabian-oryx-${i + 1}.jpg`, caption: cap, isDefault: i === 0, sortOrder: i + 1 });

// ---------- detail page ----------
const det = (await api('GET', `/suppliers/${id}`)).json;
await api('PUT', `/suppliers/${id}`, { ...det, legalName: SUP.legalName, address: SUP.address, latitude: SUP.lat, longitude: SUP.lng, stateId: c.stateId, countryId: c.countryId,
  landmarkIds: pick(landmarks, SUP.landmarks), amenityIds: pick(amen, SUP.amenities), themeIds: pick(themes, SUP.themes), salesChannelIds: Object.values(channels),
  websiteUrl: SUP.website, inclusion: SUP.inclusion, exclusion: SUP.exclusion, notes: SUP.descriptionEn, profileImageUrl: imgs[0].url,
  airportCode: 'DXB', airportDistanceKm: 14, cityCentreDistanceKm: 2, areaType: 'City', internalRating: '4', priority: 'High',
  fireSafetyCertified: true, fireSafetyDocumentUrl: doc['fire-safety'], healthSafetyCertified: true, healthSafetyDocumentUrl: doc['health-safety'],
  factsheetUrl: doc.factsheet, complianceDocumentUrl: doc.compliance,
  portalCanViewContracts: true, portalCanViewAllotments: true, portalCanViewPromotions: true, portalCanViewBookings: true, portalCanViewInvoices: true, portalCanViewRedemptions: true,
  isOnline: true });

// ---------- contacts ----------
const haveC = items((await api('GET', `/suppliers/${id}/contacts`)).json).map(x => x.name);
for (const [i, k] of SUP.contacts.entries()) {
  if (haveC.includes(k.name)) continue;
  await api('POST', `/suppliers/${id}/contacts`, { id: 0, supplierId: id, contactTypeId: roles[k.role], name: k.name, designation: k.designation, department: k.department,
    email: mail(k.name.toLowerCase().replace(/[^a-z]+/g, '.')), phone: `+971 4 557 21${91 + i}`, mobile: `+971 50 ${640 + i * 7} ${String((3810 + i * 1137) % 10000).padStart(4, '0')}`, fax: null, isPrimaryContact: !!k.primary, isActive: true });
}
// ---------- addresses: 1 primary, 2 correspondence ----------
await api('PUT', `/supplier/suppliers/${id}/addresses`, { addressType: 1, addressLine1: 'Office 1408, Prime Tower', addressLine2: 'Business Bay', addressLine3: 'Dubai', postalCode: 'P.O. Box ' + SUP.postalCode, countryId: c.countryId, stateId: c.stateId, cityId: c.id, phone: SUP.phone, email: mail('reservations'), fax: '+971 4 557 2199' });
await api('PUT', `/supplier/suppliers/${id}/addresses`, { addressType: 2, addressLine1: 'Accounts Department, Office 1408, Prime Tower', addressLine2: 'Business Bay', addressLine3: 'Dubai', postalCode: 'P.O. Box ' + SUP.postalCode, countryId: c.countryId, stateId: c.stateId, cityId: c.id, phone: '+971 4 557 2195', email: mail('accounts'), fax: '+971 4 557 2199' });
// ---------- bank on the AED currency ----------
const curs = items((await api('GET', `/supplier/suppliers/${id}/currencies`)).json);
const sc = curs.find(x => x.currencyId === cur[SUP.currency]) || curs[0];
await api('PUT', `/supplier/suppliers/currencies/${sc.supplierCurrencyId}/bank`, { payTo: SUP.legalName, banker: SUP.bank.banker, accountNumber: SUP.bank.account, ibanIfsc: iban(SUP.bank.bankCode, SUP.bank.account), swiftCode: SUP.bank.swift, sortCode: null });
// ---------- tax ----------
await api('PUT', `/supplier/suppliers/${id}/documents`, { pan: null, panFileUrl: null, tan: null, tanFileUrl: null, vat: SUP.trn, vatFileUrl: doc['vat-certificate'], defaultTaxId: vat5 ?? null, stock: false, brochureSupport: false });
// ---------- content ----------
const cont = (await api('GET', `/suppliers/${id}/content`)).json || {};
const descriptions = [{ id: 0, languageId: langs.English, languageName: 'English', description: SUP.descriptionEn, sortOrder: 1 }];
if (langs.Arabic) descriptions.push({ id: 0, languageId: langs.Arabic, languageName: 'Arabic', description: SUP.descriptionAr, sortOrder: 2 });
await api('PUT', `/suppliers/${id}/content`, { ...cont, supplierId: id, isOverride: false, isOnline: true, propertyCategory: null, nationalRating: null,
  location: 'Head office in Prime Tower, Business Bay, 2 km from Downtown Dubai. Desert camp at Al Lahbab (45 min); dhow jetties at Dubai Creek (Al Seef) and Dubai Marina.',
  policy: 'Tours and transfers: free cancellation up to 24 hours before the service, 50% charged within 24 hours, no-show charged in full. Theme-park tickets and visas are non-refundable once issued. Children under 3 travel free on shared tours without a seat.',
  mandatoryFees: 'None. All entrance fees named in the itinerary are included; Dubai Marina dhow cruises include the marina access fee.',
  fees: 'Pick-up outside Dubai city limits: AED 50 per vehicle. Private guide on request. Waiting time on airport transfers: 60 minutes free, then AED 50 per hour.',
  amenities: 'Air-conditioned vehicles with Wi-Fi, child seats on request, bottled water, wheelchair-accessible van on request (48 hours notice).',
  businessAmenities: 'Groups and MICE desk: coach transfers for conferences, private desert dinners for up to 400 guests, branded welcome boards at the airport.',
  attraction: 'Burj Khalifa, The Dubai Mall, Dubai Frame, Global Village, Dubai Miracle Garden, Palm Jumeirah, Sheikh Zayed Grand Mosque, Louvre Abu Dhabi, Ferrari World Abu Dhabi.',
  dining: 'Desert safari: BBQ buffet dinner with vegetarian options at the camp. Dhow cruises: international buffet with live cooking station; soft drinks included.',
  recreation: 'Dune bashing, camel rides, sand-boarding, henna painting, tanoura and fire shows at the camp; quad bikes and dune buggies as optional extras.',
  whatToExpect: SUP.descriptionEn,
  instructions: 'Show the e-voucher on your phone. Shared tours: wait in the hotel lobby 15 minutes before the pick-up time. Airport arrivals: the driver waits after customs with a name board.',
  specialInstructions: 'Pick-up times are sent by SMS and e-mail the evening before. Desert safari is not suitable for pregnant guests, infants under 6 months or guests with back problems.',
  room: null, spa: null, renovation: null, descriptions, images: imgs });

// ---------- approve ----------
const cur2 = (await api('GET', `/supplier/suppliers/${id}`)).json;
if (cur2?.status !== 1) await api('PUT', `/supplier/suppliers/${id}`, { ...base, status: 1, code: cur2?.code, email: cur2?.email || mail('reservations') });
const fin = (await api('GET', `/suppliers/${id}`)).json;
console.log(`\n-> id ${id} ${fin.code} ${fin.name} status ${fin.status} types [${fin.supplierTypeName}] landmarks ${fin.landmarkIds?.length} themes ${fin.themeIds?.length} amenities ${fin.amenityIds?.length} channels ${fin.salesChannelIds?.length}`);
