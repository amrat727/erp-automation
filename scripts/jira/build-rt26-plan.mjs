// Builds the Jira plan for the 26 Dec 2026 retest from reports/Jira/rt26/result-*.json.
// Skips tickets another session already updated (rt26/SKIP-done-elsewhere.json) and drops new-bug drafts listed in DROP.
// Writes reports/Jira/rt26/plan-retest.json (existing tickets) and plan-newbugs.json (new bugs), and prints a summary.
//   node scripts/jira/build-rt26-plan.mjs
import fs from 'fs';
const D = 'reports/Jira/rt26/';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const skip = new Set(JSON.parse(fs.readFileSync(D + 'SKIP-done-elsewhere.json', 'utf8')).skip);
const input = Object.fromEntries('ABCDEF'.split('').flatMap(g => JSON.parse(fs.readFileSync(`${D}input-${g}.json`, 'utf8')).map(i => [i.key, i])));
// new-bug drafts that are folded into an existing ticket instead (key: group+index)
const DROP = JSON.parse(process.env.DROP || '{}');
const retest = [], newbugs = [], missing = [], data = [], counts = {};
for (const g of 'ABCDEF') {
  const f = `${D}result-${g}.json`;
  if (!fs.existsSync(f)) { console.log(`! ${f} missing`); continue; }
  const r = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const x of r.results) {
    counts[x.result] = (counts[x.result] || 0) + 1;
    if (skip.has(x.key) || x.result === 'skipped') continue;
    const pb2b = x.key.startsWith('PB2B');
    const result = { fixed: 'fixed', back: pb2b ? 'keep' : 'reopen', comment: 'comment', notcheckable: 'comment' }[x.result];
    if (!result) { console.log(`? ${x.key} result ${x.result}`); continue; }
    retest.push({ key: x.key, verdict: x.result, result, comment: x.comment, shots: (x.shots || []).filter(s => fs.existsSync(s)), summary: input[x.key]?.summary });
  }
  (r.newBugs || []).forEach((b, i) => {
    const id = g + i;
    if (DROP[id]) return;
    const epicName = { A: 'Accounts', B: 'Reservation', C: 'Quotes', D: 'Supplier', E: 'Insights', F: 'CRM' }[g];
    newbugs.push({ id, result: 'new', project: b.project || 'KAN', summary: b.title, epicGuess: b.epic || epicName,
      description: [`Screen: ${b.screen || '-'}`, `Steps: ${b.steps || '-'}`, `Expected: ${b.expected || '-'}`, `Actual: ${b.actual || '-'}`, 'Found during the 26 Dec 2026 retest of Ready-for-Testing tickets (DMC, real user through the screens).'].join('\n'),
      shots: (b.shots || []).filter(s => fs.existsSync(s)), labels: ['retest-26dec'] });
  });
  missing.push(...(r.missingFields || []).map(m => `${g}: ${m}`));
  data.push(...(r.dataTouched || []).map(m => `${g}: ${typeof m === 'string' ? m : JSON.stringify(m)}`));
}
fs.writeFileSync(D + 'plan-retest.json', JSON.stringify(retest, null, 1));
fs.writeFileSync(D + 'plan-newbugs.json', JSON.stringify(newbugs, null, 1));
fs.writeFileSync(D + 'missing-and-data.json', JSON.stringify({ missing, data }, null, 1));
console.log('verdicts (all, incl. skipped):', counts);
console.log('to update in Jira:', retest.length, '| new bugs:', newbugs.length, '| epics:', Object.keys(cfg.epics).join(', '));
for (const v of ['back', 'comment', 'notcheckable']) console.log(`${v}: ${retest.filter(x => x.verdict === v).map(x => x.key).join(' ')}`);
