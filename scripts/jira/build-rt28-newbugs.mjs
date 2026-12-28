// 28 Dec retest: collects newBugs from reports/Jira/rt28/result-*.json + extra-newbugs.json, skips titles already raised
// (reports/Jira/rt28/raised.json: title -> key), writes plan-newbugs-<stamp>.json for revalidate.mjs.
//   node scripts/jira/build-rt28-newbugs.mjs            then  node scripts/jira/revalidate.mjs <plan>
import fs from 'fs';
const D = 'reports/Jira/rt28/';
const raised = fs.existsSync(D + 'raised.json') ? JSON.parse(fs.readFileSync(D + 'raised.json', 'utf8')) : {};
// title regex -> [epic, priority, labels]
const M = [
  [/Price Rules Audit History: the 'created' entry/, 'KAN-7', 'Low', ['price-rules', 'audit']],
  [/Content Studio: Sponsored Offers.*deleted/, 'KAN-17', 'High', ['content-studio', 'no-delete']],
  [/Content Studio Audit History shows internal codes/, 'KAN-17', 'Medium', ['content-studio', 'audit']],
  [/Trial Balance: Classification column mixes/, 'KAN-7', 'Low', ['trial-balance', 'wording']],
  [/Checkout status column shows a green 'Ready' dot/, 'PB2B-3', 'Medium', ['on-request', 'checkout']],
  [/Simulate a Price: a percentage markup/, 'KAN-7', 'Medium', ['price-rules', 'rounding']],
  [/Price Rules list: the 'Applies to' column/, 'KAN-7', 'Low', ['price-rules', '1366px']],
  [/Blocked supplier: its contract can still be deactivated/, 'KAN-9', 'Medium', ['supplier', 'blocked']],
  [/Transactions: the receipt and the supplier payment of booking 000828/, 'KAN-14', 'Low', ['accounting']],
  [/greyed-out USD \/ INR row gives no reason/, 'KAN-7', 'Low', ['supplier-invoice', 'tooltip']],
  [/sell below cost is still sent to the server/, 'KAN-13', 'Low', ['quote-grid']],
  [/removing a line deletes it/, 'KAN-13', 'Medium', ['quote-grid', 'no-delete']],
  [/progress bar says 'Draft'/, 'KAN-13', 'Medium', ['quote-status']],
  [/older lines show bare figures/, 'KAN-13', 'Low', ['quote-grid', 'currency']],
  [/Excursion Setup > Timeslots: every timeslot row has a Delete/, 'KAN-6', 'Medium', ['excursion', 'no-delete']],
  [/Feedback Questions Audit History shows the group as a number/, 'KAN-15', 'Low', ['feedback', 'audit']],
  [/Enquiries Audit History: a reply entry shows 'Sent to agent:807'/, 'KAN-15', 'Low', ['enquiry', 'audit']],
  [/Supplier Invoices Audit History: 'Reservation' shows the lead traveller/, 'KAN-7', 'Low', ['supplier-invoice', 'audit']],
  [/A booked quote's status can still be changed/, 'KAN-13', 'High', ['quote-status']],
  [/Configuration > Add-ons: rate rows have a 'Remove row' bin/, 'KAN-9', 'Medium', ['supplier', 'add-ons', 'no-delete']],
  [/^Sizes: list rows on Product Types/, 'KAN-8', 'Medium', ['sizes', 'KAN-190']],
  [/Audit History of Journals and Agent Invoices shows amounts without currency/, 'KAN-7', 'Low', ['audit', 'currency']],
  [/Service voucher leaves 'Room and meal plan' empty/, 'PB2B-4', 'Medium', ['voucher', 'documents']],
  [/Contract form: typing -150 in the Adult price/, 'KAN-11', 'Medium', ['contracts', 'validation']],
  [/"Open Room Ranking" opens Configuration with the Room ranking section collapsed/, 'KAN-9', 'Low', ['promotions', 'room-ranking']],
  [/000813|000846|no supplier/i, 'KAN-14', 'High', ['supplier-missing', 'package']],
];
const extra = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : [];
const drafts = [];
for (const f of fs.readdirSync(D).filter(f => /^result-.*\.json$/.test(f)))
  for (const b of JSON.parse(fs.readFileSync(D + f, 'utf8')).newBugs || []) drafts.push({ ...b, from: f });
for (const b of JSON.parse(fs.readFileSync(D + 'extra-newbugs.json', 'utf8'))) drafts.push({ ...b, from: 'extra' });
for (const b of extra) drafts.push({ ...b, from: 'extra2' });
const plan = [], unmapped = [];
for (const b of drafts) {
  if (raised[b.title]) continue;
  const m = M.find(([re]) => re.test(b.title)); if (!m) { unmapped.push(`${b.from}: ${b.title}`); continue; }
  for (const s of b.shots || []) if (!fs.existsSync(s)) throw Error('missing shot ' + s);
  const description = [`Screen: ${b.screen}`, `Steps: ${b.steps}`, `Expected: ${b.expected}`, `Actual: ${b.actual}`,
    `Found on DMC, 28 Dec 2026, during the retest of the Ready for Testing tickets (real user, ERP + agent portal).`].join('\n');
  plan.push({ result: 'new', project: b.project, type: 'Bug', epic: m[1], priority: m[2], labels: ['automation', 'retest-28dec', ...m[3]], summary: b.title, description, shots: b.shots || [] });
}
const out = D + `plan-newbugs-${new Date().toISOString().slice(11, 16).replace(':', '')}.json`;
fs.writeFileSync(out, JSON.stringify(plan, null, 1));
console.log(out, plan.length, 'new'); for (const b of plan) console.log(' ', b.project, b.epic, b.priority, '|', b.summary.slice(0, 90));
if (unmapped.length) console.log('UNMAPPED:\n ' + unmapped.join('\n '));
