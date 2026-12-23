// Raises the package B2B bugs of 19 Dec in PB2B (assigned Sahil). node reports/Jira/pkg19/raise.mjs [--dry-run]
import 'dotenv/config'; import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('../b2b-automation/jira/structure.json', 'utf8')); const BASE = cfg.site; const DRY = process.argv.includes('--dry-run');
const auth = 'Basic ' + Buffer.from(process.env.JIRA_EMAIL + ':' + process.env.JIRA_API_TOKEN).toString('base64');
const P = t => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }); const H = t => ({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: t }] });
const ENV = 'B2B portal https://b2b.nexgenpilot.com, company DMC, agent Sahil Chauhan (761), 18-19 Dec 2026. Package: "Dubai City & Desert Explorer 3 Nights - March 2027" (ERP package 90: Bastakiya Courtyard Hotel 3 nights + DXB airport transfer 14:30 + Dubai City Tour + Evening Desert Safari, all contracted). Test booking #000813 (Rohan Mehta, 10-13 Mar 2027, 2 adults, AED 2,788.80 on credit line).';
const D = 'reports/Jira/pkg19/';
const bugs = [
 { id: 'B2B-054', epic: 'Search & Book', comp: 'Search – Cart & Checkout', pri: 'High', title: 'Package checkout: the transfer pick-up point, drop-off, time and flight the agent types are not saved - ERP reservation shows them all empty',
   steps: '1. Search > Packages > Dubai, 10 Mar 2027, 2 adults > Customize & Book > Book\n2. Transfer section: Pickup from "DXB Terminal 3", Drop at "Bastakiya Courtyard Hotel", Pickup time 02:30 PM, Flight "EK 511" > accept terms > Pay from credit line\n3. ERP > Reservations > 000813 > Itinerary > transfer line 538',
   actual: 'The booking is made, but the transfer line has no pick-up point, no drop-off, no time and no flight number - everything the agent typed is lost. The driver would not know where or when to collect the guests. Also, the package itself already says "Airport (DXB) → Hotel (Bastakiya Courtyard Hotel) · 14:30", yet the checkout fields start empty, so the agent has to type it again. (KAN-309 fixed the same for reservations made from a package in the ERP; the agent checkout route still loses it.)',
   expected: 'What the agent types is saved on the transfer line (pick-up, drop-off, time, flight) and shown in the ERP, voucher and booking page. The fields start filled with the package\'s own route and time.', shots: ['pkg-checkout-filled.png', 'r813-Itinerary.png'] },
 { id: 'B2B-055', epic: 'Search & Book', comp: 'Search – Packages & Bundles', pri: 'High', title: 'Package booked by an agent loses its contracts: both tours go "On Request" with no supplier, the hotel has no hotel name and no cancellation rules',
   steps: '1. Book package "Dubai City & Desert Explorer" for 10 Mar 2027 as the agent (no upgrade needed - the checkout terms are the same)\n2. Look at the cancellation terms at checkout\n3. Open booking #000813 on the portal and reservation 000813 in the ERP',
   actual: 'The search priced every part from its contract (total AED 1,796.55 = hotel 1,134 + transfer 189 + tour 199.50 + safari 274.05). But at checkout only the transfer shows contract terms; the hotel and both tours say "Terms on request - confirmed by our team". After booking: both tours are "On Request", with no supplier (Arabian Dunes Tours is missing) and 0 adults; the hotel line has partner "Contracted", no hotel name, no travellers and no cancellation rules. ERP shows "2 awaiting supplier".',
   expected: 'Each part of a contracted package is booked against its own contract and supplier, like the transfer: the hotel and tours keep supplier, name, travellers and cancellation rules, and are confirmed if the contract allows instant confirmation.', shots: ['r813-Itinerary.png', 'pkg-813.png'] },
 { id: 'B2B-056', epic: 'Search & Book', comp: 'Search – Cart & Checkout', pri: 'Medium', title: 'After paying, the package screen says "Booking confirmed - Confirmed with the supplier" but the booking is On Request',
   steps: '1. Book the package as the agent and pay from the credit line\n2. Read the success screen\n3. Open the booking',
   actual: 'The success screen says "Booking confirmed" and "Confirmed with the supplier", with a small "Confirmed — some parts on request". The booking itself is "On Request" (2 of 4 services are on request).',
   expected: 'The success screen says the true status, e.g. "Booking received - 2 services on request, we\'ll confirm them with the supplier".', shots: ['pkg-booked.png', 'pkg-813.png'] },
 { id: 'B2B-057', epic: 'Search & Book', comp: 'Search – Cart & Checkout', pri: 'Medium', title: 'Package checkout says "TRAVEL 10 – 12 Mar 2027 · 2 nights" for a 3-night package (10 – 13 Mar)',
   steps: '1. Customize & Book the 3-night package for 10 Mar 2027 > Book\n2. Look at the summary at the top of Checkout',
   actual: 'Checkout shows "TRAVEL 10 – 12 Mar 2027, 2 nights". The search card, the package page and the booking afterwards all say 10 – 13 Mar, 3 nights.',
   expected: 'Checkout shows 10 – 13 Mar 2027, 3 nights.', shots: ['pkg-checkout.png'] },
 { id: 'B2B-058', epic: 'Bookings', comp: 'Bookings – Booking Detail', pri: 'Medium', title: 'Package booking: travellers are not put on the right services - nobody on the hotel, only the lead on a private transfer for 2',
   steps: '1. Book the package for 2 adults (lead Rohan Mehta, adult 2 Priya Mehta)\n2. At checkout, look at which services each adult is on\n3. Booking page > Travellers "Who\'s on What"; ERP > 000813 > Travellers / Itinerary',
   actual: 'At checkout adult 2 is listed only on "Hotel, City Tour, Desert Safari" - not on the transfer. On the booking page "Who\'s on What" shows nobody on the Heritage Suite hotel and says "Everyone is on 1 of 4 services". In the ERP the hotel has 0 travellers, the transfer has only the lead (for 2 adults), and the tours have the 2 travellers but "0 adults".',
   expected: 'Every guest of the package is on every service of the package (hotel, transfer and tours), and the counts match on both screens.', shots: ['pkg-813.png', 'r813-Travellers.png'] },
 { id: 'B2B-059', epic: 'Search & Book', comp: 'Search – Packages & Bundles', pri: 'Low', title: 'Package "Upgrade your stay" shows no price - the agent sees the extra AED 992.25 only after choosing it',
   steps: '1. Customize & Book the package > Upgrade on the hotel\n2. Look at the Heritage Suite option\n3. Pick it',
   actual: 'The window lists "Heritage Suite · Room only" with no price or difference, and says "The package total updates once you pick an upgrade". After picking, the total jumps from AED 1,796.55 to AED 2,788.80.',
   expected: 'Each upgrade shows its extra cost (e.g. "+ AED 992.25") before the agent picks it.', shots: ['pkg-upgrade.png', 'pkg-upgraded.png'] },
 { id: 'B2B-060', epic: 'Search & Book', comp: 'Search – Packages & Bundles', pri: 'Medium', title: 'Dynamic packages appear in search with "Customize & Book" for an agent without Package Builder - opening one gives an error with a useless "Try Again"',
   steps: '1. As an agent whose plan has no Package Builder: Search > Packages > Dubai, 15 Apr 2027\n2. The Dynamic package "Dubai Creek & City Flexi Stay" is listed > Customize & Book',
   actual: 'The page says "Dynamic packages are priced live by the Package Builder, which your account doesn\'t include. Contact your back office." with "Try Again" (which can never work). The search form also offers Package type "Dynamic", "Include Contracted Services" and "From airport (live pricing)" to this agent.',
   expected: 'An agent without Package Builder does not see Dynamic packages or the Dynamic-only search options (or the card says it cannot be booked on this plan); no "Try Again" for a plan limit.', shots: ['pkg-cust-apr.png'] },
 { id: 'B2B-061', epic: 'Search & Book', comp: 'Search – Cart & Checkout', pri: 'Low', title: 'Checkout fills "Mr" as the title of every traveller - a female guest is saved as "Mr" unless the agent notices',
   steps: '1. Book any package / hotel for 2 adults\n2. Look at Title of Adult 1 and Adult 2 before typing anything',
   actual: 'Title is already "Mr" for every adult. Our test booking went through as "Mr Priya Mehta" because the field did not have to be touched.',
   expected: 'Title starts empty and is required (or defaults only for the lead), so the agent must choose it.', shots: ['pkg-checkout.png', 'pkg-813.png'] },
];
const map = fs.existsSync(D + 'map.json') ? JSON.parse(fs.readFileSync(D + 'map.json', 'utf8')) : {};
for (const b of bugs) {
  if (map[b.id]) { console.log('=', b.id, map[b.id]); continue; }
  if (DRY) { console.log('would', b.id, b.pri, b.comp, b.title.slice(0, 80)); continue; }
  const description = { type: 'doc', version: 1, content: [P(`Module: ${b.epic} | Screen: ${b.comp} | Severity: ${b.pri}`), H('Steps to reproduce'), ...b.steps.split('\n').map(P), H('Actual result'), P(b.actual), H('Expected result'), P(b.expected), P('Environment: ' + ENV + ' Bug ID: ' + b.id)] };
  const r = await fetch(BASE + '/rest/api/3/issue', { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ fields: { project: { key: 'PB2B' }, issuetype: { name: 'Bug' }, summary: `${b.id}: ${b.title}`.slice(0, 250), description, parent: { key: cfg.epics[b.epic].key }, components: [{ name: b.comp }], priority: { name: b.pri }, labels: ['automation', 'package', 'data-flow'], assignee: { accountId: cfg.assignee } } }) });
  const d = await r.json(); if (!d.key) { console.log('!', b.id, r.status, JSON.stringify(d).slice(0, 300)); continue; }
  let n = 0; for (const f of b.shots) { const form = new FormData(); form.append('file', new Blob([fs.readFileSync(D + f)], { type: 'image/png' }), `${b.id}-${f}`); const x = await fetch(BASE + `/rest/api/3/issue/${d.key}/attachments`, { method: 'POST', headers: { Authorization: auth, 'X-Atlassian-Token': 'no-check' }, body: form }); if (x.ok) n++; }
  map[b.id] = d.key; fs.writeFileSync(D + 'map.json', JSON.stringify(map, null, 1)); console.log('+', b.id, '->', d.key, b.pri, 'shots', n);
}
