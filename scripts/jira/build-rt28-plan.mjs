// Merges the 28 Dec retest results (reports/Jira/rt28/result-*.json) into a revalidate.mjs plan:
//   fixed -> Complete, back -> Reopened + Sahil (KAN) / keep Ready + Sahil (PB2B), comment / notcheckable -> comment only.
//   node scripts/jira/build-rt28-plan.mjs   ->  reports/Jira/rt28/plan-retest.json
import fs from 'fs';
const D = 'reports/Jira/rt28/';
const want = new Set(['A', 'A2', 'B', 'B2', 'C', 'C2', 'D', 'D2', 'E', 'E2', 'F', 'F2'].flatMap(g => JSON.parse(fs.readFileSync(D + `input-${g}.json`, 'utf8')).map(i => i.key)));
const plan = [], seen = new Set();
for (const f of fs.readdirSync(D).filter(f => /^result-.*\.json$/.test(f)))
  for (const x of JSON.parse(fs.readFileSync(D + f, 'utf8')).results) {
    if (seen.has(x.key)) throw Error('duplicate ' + x.key); seen.add(x.key);
    if (!want.has(x.key)) throw Error('not in input ' + x.key);
    const result = x.result === 'fixed' ? 'fixed' : x.result === 'back' ? (x.key.startsWith('PB2B') ? 'keep' : 'reopen') : 'comment';
    const shots = (x.shots || []).filter(s => fs.existsSync(s) || (console.log('  (missing shot dropped) ' + s), false));
    plan.push({ key: x.key, result, comment: x.comment, shots });
  }
const missing = [...want].filter(k => !seen.has(k));
plan.sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }));
fs.writeFileSync(D + 'plan-retest.json', JSON.stringify(plan, null, 1));
const c = {}; for (const x of plan) c[x.result] = (c[x.result] || 0) + 1;
console.log('plan', plan.length, c, missing.length ? 'MISSING ' + missing.join(' ') : 'all covered');
for (const x of plan.filter(p => p.result !== 'fixed')) console.log(' ', x.key, x.result);
