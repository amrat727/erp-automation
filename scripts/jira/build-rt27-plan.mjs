// Merges the 27 Dec retest results (reports/Jira/rt27/result-{B,P,M}.json) into revalidate.mjs plans:
//   plan-retest.json (fixed -> Complete, back -> Reopened+Sahil (KAN) / keep+Sahil (PB2B), comment/notcheckable -> comment only)
//   plan-newbugs.json (new bugs with epic, priority, labels)
//   node scripts/jira/build-rt27-plan.mjs
import fs from 'fs';
const D = 'reports/Jira/rt27/';
const res = ['B', 'P', 'M'].map(g => JSON.parse(fs.readFileSync(D + `result-${g}.json`, 'utf8')));
const retest = [];
for (const r of res) for (const x of r.results) {
  const result = x.result === 'fixed' ? 'fixed' : x.result === 'back' ? (x.key.startsWith('PB2B') ? 'keep' : 'reopen') : 'comment';
  for (const s of x.shots || []) if (!fs.existsSync(s)) throw Error('missing shot ' + s);
  retest.push({ key: x.key, result, comment: x.comment, shots: x.shots || [] });
}
// new bugs: title -> [epic, priority, extra labels]
const M = [
  [/Chauffeur hire shown as "On request"/, 'PB2B-3', 'High', ['chauffeur', 'on-request']],
  [/Meal plan upgrades/, 'KAN-12', 'Low', ['package', 'tooltip']],
  [/Seat in Coach/, 'KAN-12', 'Medium', ['package', 'upgrades']],
  [/NeedsReview/, 'PB2B-3', 'High', ['package', 'checkout', 'payment']],
  [/Show supplier names: No/, 'PB2B-4', 'Medium', ['package', 'supplier-names']],
  [/no confirmation number/, 'PB2B-4', 'Medium', ['package', 'transfer', 'documents']],
  [/without a price/, 'KAN-13', 'Medium', ['pricing-access', 'KAN-204']],
  [/Pricing tab is blank/, 'KAN-13', 'Low', ['pricing-access', 'KAN-204']],
  [/Booking Value AED 0.00/, 'KAN-14', 'High', ['pricing-access', 'KAN-204', 'accounting']],
  [/Sale GBP 415.50/, 'KAN-13', 'Medium', ['pricing-access', 'KAN-204']],
];
const newbugs = [];
for (const r of res) for (const b of r.newBugs || []) {
  const m = M.find(([re]) => re.test(b.title)); if (!m) throw Error('no mapping for ' + b.title);
  for (const s of b.shots || []) if (!fs.existsSync(s)) throw Error('missing shot ' + s);
  const description = [`Screen: ${b.screen}`, `Steps: ${b.steps}`, `Expected: ${b.expected}`, `Actual: ${b.actual}`,
    `Found on DMC, 27 Dec 2026, during the retest of the Ready for Testing tickets (real user, ERP + agent portal).`].join('\n');
  newbugs.push({ result: 'new', project: b.project, type: 'Bug', epic: m[1], priority: m[2], labels: ['automation', 'retest-27dec', ...m[3]], summary: b.title, description, shots: b.shots || [] });
}
fs.writeFileSync(D + 'plan-retest.json', JSON.stringify(retest, null, 1));
fs.writeFileSync(D + 'plan-newbugs.json', JSON.stringify(newbugs, null, 1));
const c = {}; for (const x of retest) c[x.result] = (c[x.result] || 0) + 1;
console.log('retest', retest.length, c); for (const x of retest) console.log(' ', x.key, x.result, x.shots.length + ' shots');
console.log('new bugs', newbugs.length); for (const b of newbugs) console.log(' ', b.project, b.epic, b.priority, '|', b.summary.slice(0, 90));
