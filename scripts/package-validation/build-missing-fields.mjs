// Builds reports/Package-Validation/Package-Missing-Fields-23Dec2026.xlsx:
// the 13 fields a real user needs for package setup and selling that the Package screens do not have (23 Dec validation),
// plus the fields the Add Package form has today. Not raised in Jira (user's instruction).
//   node scripts/package-validation/build-missing-fields.mjs
import ExcelJS from 'exceljs';

const OUT = 'reports/Package-Validation/Package-Missing-Fields-23Dec2026.xlsx';
const FONT = { name: 'Arial', size: 10 };

// [area, missing field, today in the system, what it should do, why a DMC needs it, seen in the test, priority, where]
const missing = [
  ['Pricing', 'Child price (with bed / without bed) and infant price',
    'A Static package has one Base price, per person or per package. Children and infants pay the adult price.',
    'Child price bands by age (e.g. 2-5, 6-11) with and without an extra bed, and an infant price (often free).',
    'Family packages are the main Dubai product; agents compare child prices first. Charging a child the adult price loses the sale.',
    'Reservation 000830: 2 adults + 1 child aged 8 = 3 x AED 1,450 = AED 4,350; the child paid the full adult price.',
    'High', 'Add Package > Package type (Static) > Base price'],
  ['Pricing', 'Single supplement / price by room occupancy',
    'One "per person" price only. Nothing for a single traveller or a third person in the room.',
    'Price per person in single, double (twin) and triple sharing, or a single supplement and a third-person reduction.',
    'Packages are sold "per person sharing a double"; a single traveller or a triple room needs its own price.',
    'Terms of package 104 had to say "Child and single prices on request".',
    'High', 'Add Package > Base price / Price basis'],
  ['Pricing', 'Seasonal prices within the validity',
    'One price for the whole validity period (e.g. 1-30 Apr 2027).',
    'Price bands by travel date inside the validity (low season, Eid, Dubai Shopping Festival, New Year).',
    'Hotel contracts change price by season; one fixed package price either loses money in peak or is too high in low season.',
    'Package 104 had to be limited to one month (April) to keep one price.',
    'Medium', 'Add Package > Valid dates + Base price'],
  ['Availability', 'Blackout / stop-sale dates',
    'Only one Valid dates range. No dates inside it can be closed.',
    'List of dates (or ranges) inside the validity when the package cannot be booked.',
    'Events (Eid, F1 Abu Dhabi, Expo-type events) sell out hotels; the package must close for those nights.',
    'Not possible to set on package 104 / 105.',
    'Medium', 'Add Package > Valid dates'],
  ['Availability', 'Departure days / fixed departure dates',
    'A package can start on any day of the validity.',
    'Choose start weekdays (e.g. only Thu, Fri) or a list of fixed departure dates for group tours.',
    'Group and guided packages run on fixed days; tours and dhow cruises operate on set days.',
    'Any start date in April was accepted for package 104.',
    'Low', 'Add Package > Valid dates'],
  ['Sales rules', 'Sale period (bookable from / until)',
    'Only "Book Before (days)" before travel. Validity is the TRAVEL period.',
    'A separate sale window: the dates on which the package may be booked (e.g. early-bird sale 1-31 Jan for travel in April).',
    'Promotions and early-bird packages are sold for a limited time, separate from when guests travel.',
    'Package 104: travel 1-30 Apr 2027, can be booked any time until 10 days before travel.',
    'Medium', 'Add Package > Book Before (days)'],
  ['Sales rules', 'Markets / nationalities / agent groups allowed',
    'No field. A published package is offered to every agent and every guest nationality.',
    'Pick the source markets, guest nationalities and/or agent groups that may see and book the package.',
    'Visa rules and prices differ by market (GCC, India, Europe); some packages are made for one market only.',
    'Packages 104-106 have no market setting.',
    'Medium', 'Add Package > Agent booking'],
  ['Hotel setup', 'Room type, number of rooms and sharing basis on the package hotel',
    'The hotel service has only Check-in day, Nights, Meal plan and Minimum stars. The system decides the rooms itself.',
    'Room type, rooms per booking and sharing rule (e.g. "2 adults per Double, 3rd adult in a Triple").',
    'The rooming decides cost and margin; the user must control it, not the system.',
    'QT-000233: 3 adults got Double + Single (KAN-399, margin 37% -> 14%); 000830: "1 x Triple" vs LPO "Occupancy Double" (KAN-400).',
    'High', 'Add Services > Accommodation > Service Details'],
  ['Booking', 'Child ages when booking',
    'Add Reservation (Room Wise / Pax Wise) and the quote configuration take only a number of children.',
    'An age for each child (and infant), used for hotel child policy, tour child prices and package child price.',
    'Every hotel and activity child price depends on age; without it the price is a guess.',
    '000830: tours were charged child rates (AED 73.50, 131.25) although no age was ever entered.',
    'High', 'Add Reservation > Configuration; Add Quote > Configuration'],
  ['Booking', 'Package name and policies on the booking and its documents',
    'After "From a Package" the reservation has only separate services. Nothing says which package it came from.',
    'Show the package (name, link) on the reservation and print its inclusions, exclusions, cancellation rules and terms on the itinerary and confirmation.',
    'Staff must see the booking was sold as a package (fixed price, package cancellation rules); the guest must see what is included.',
    '000830 Summary and the Itinerary / Booking confirmation PDFs do not mention package 104 or its inclusions.',
    'Medium', 'Reservation > Summary; Documents'],
  ['Booking', 'Deposit / payment terms per package',
    'No field. The agent\'s general credit terms apply.',
    'Deposit (% or amount) at booking and balance due X days before travel.',
    'Packages with non-refundable parts (visa, peak hotels) need money in advance.',
    'Packages 104-106 have no payment terms.',
    'Medium', 'Add Package > Policies'],
  ['Setup', 'Package code',
    'Only a long name (e.g. "Old Dubai Heritage Escape 3 Nights - April 2027"). No short code.',
    'A short unique code (e.g. DXB-HER-3N) shown in the list, on quotes, bookings and to agents.',
    'Sales staff and agents quote packages by code on the phone and in e-mails; names are long and look alike (see KAN-301).',
    'Package list shows many names starting "Dubai ...".',
    'Low', 'Add Package > Name'],
  ['Pricing', 'VAT setting on a Static (fixed) price',
    'Base price has no tax field. Nothing says whether AED 1,450 includes UAE VAT.',
    'Choose "price includes VAT 5%" or "VAT added on top", so invoices show the VAT correctly.',
    'UAE VAT must be shown on the tax invoice; a fixed package price must be clear about it.',
    'Package 104: AED 1,450 per person, no VAT information.',
    'Medium', 'Add Package > Base price'],
];

// fields the Add Package form has today (23 Dec 2026, build v1.0.2)
const today = [
  ['Basics', 'Name*, Valid dates (travel from - to), Currency*, Pax min, Pax max, Book Before (days), Nights, Cities*, Themes (+ Add new Theme), Description, Images'],
  ['Type and price', 'Package type: Static (Base price*, Price basis per person / per package) - Contracted (priced from contracts at booking) - Dynamic'],
  ['Agent booking', 'Show service prices to agents (or package total only), Show supplier names, Agents may cancel services one by one, Agents can add / remove / change services'],
  ['Services', 'Accommodation (check-in day, nights, meal plan, minimum stars), Transfer (pick-up / drop-off type and place, day, time), Excursion (day, start time), Flight, Others (day, days charged); contracted services only'],
  ['Policies', 'Highlights, Inclusions, Exclusions (lines); Cancellation rules (from / to days before, % or amount) for Static; Notes; Terms & conditions'],
  ['After saving', 'Upgrades (room, meal plan, services), Alternates (hotels, transfers, activities, others), Publish / Unpublish, Active, Audit History'],
  ['Bundles', 'Same form without Nights and Day; services are add-ons (e.g. visa + transfer)'],
];

const wb = new ExcelJS.Workbook();
const head = (ws, cols) => {
  ws.columns = cols.map(([h, w]) => ({ header: h, width: w }));
  const r = ws.getRow(1); r.font = { ...FONT, bold: true, color: { argb: 'FFFFFFFF' } };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } };
  r.alignment = { vertical: 'middle', wrapText: true }; r.height = 24;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
};
const body = ws => ws.eachRow((row, i) => { if (i > 1) row.eachCell({ includeEmpty: true }, c => {
  c.font = { ...FONT, ...(c.font?.bold ? { bold: true } : {}) }; c.alignment = { vertical: 'top', wrapText: true };
  c.border = { bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } } }; }); });

const m = wb.addWorksheet('Missing fields');
head(m, [['#', 5], ['Area', 13], ['Missing field', 30], ['Today in the system', 42], ['What it should do', 46], ['Why a DMC needs it', 42], ['Seen in the 23 Dec test', 46], ['Suggested priority', 11], ['Where to add it', 30]]);
missing.forEach((r, i) => m.addRow([i + 1, ...r]));
const pc = { High: 'FFF8CBAD', Medium: 'FFFFE699', Low: 'FFE2EFDA' };
body(m);
for (let i = 2; i <= missing.length + 1; i++) {
  m.getCell(i, 3).font = { ...FONT, bold: true };
  const c = m.getCell(i, 8); c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pc[c.value] } };
}
const n = missing.length + 1;
m.addRow([]);
const count = p => missing.filter(r => r[6] === p).length;
for (const [label, f, res] of [['Missing fields', `COUNTA(C2:C${n})`, missing.length], ['High priority', `COUNTIF(H2:H${n},"High")`, count('High')],
  ['Medium priority', `COUNTIF(H2:H${n},"Medium")`, count('Medium')], ['Low priority', `COUNTIF(H2:H${n},"Low")`, count('Low')]]) {
  const r = m.addRow(['', '', label, { formula: f, result: res }]);
  r.getCell(3).font = { ...FONT, bold: true }; r.getCell(4).font = FONT; r.getCell(4).alignment = { horizontal: 'left' };
}
const note = m.addRow(['', '', 'Note: found in the Package module validation on DMC, 23 Dec 2026 (packages 104-106, reservations 000830/000831, quote QT-000233). "Suggested priority" is the tester\'s suggestion, not agreed with the owner. Not raised in Jira.']);
note.getCell(3).font = { ...FONT, italic: true, color: { argb: 'FF595959' } };
m.mergeCells(note.number, 3, note.number, 7); note.height = 30; note.getCell(3).alignment = { wrapText: true, vertical: 'top' };
m.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };

const t = wb.addWorksheet('Package fields today');
head(t, [['#', 5], ['Section', 18], ['Fields on the Add Package screen today', 110]]);
today.forEach((r, i) => t.addRow([i + 1, ...r]));
body(t);
for (let i = 2; i <= today.length + 1; i++) t.getCell(i, 2).font = { ...FONT, bold: true };

await wb.xlsx.writeFile(OUT);
console.log('written', OUT, missing.length, 'missing fields');
