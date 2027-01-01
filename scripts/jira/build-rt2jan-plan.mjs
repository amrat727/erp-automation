// Merges the 2 Jan 2027 retest (reports/Jira/rt2jan/result-*.json):
//   plan-retest.json  : 196 tickets for revalidate.mjs (fixed -> Complete, back -> Reopened KAN / keep Ready PB2B, rest comment only)
//   plan-newbugs.json : new bugs, titles already in raised.json are skipped
//   node scripts/jira/build-rt2jan-plan.mjs
import fs from 'fs';
const D = 'reports/Jira/rt2jan/', read = f => JSON.parse(fs.readFileSync(D + f, 'utf8'));
const ready = JSON.parse(fs.readFileSync('reports/Jira/ready-2jan.json', 'utf8')), want = new Set((Array.isArray(ready) ? ready : ready.tickets || ready.issues).map(t => t.key));
const over = fs.existsSync(D + 'override.json') ? read('override.json') : {};   // key -> {result?, add?} decided by the main session
const res = {}, drafts = [];
for (const h of ['M', 'A', 'B', 'C', 'D', 'E', 'F']) {
  const r = read(`result-${h}.json`);
  for (const x of r.results) { if (!want.has(x.key)) throw Error('not in input ' + x.key); if (res[x.key]) console.log('  second result', x.key, res[x.key].result, '->', x.result, 'from', h); res[x.key] = { ...x, from: h }; }
  (r.newBugs || []).forEach((b, i) => drafts.push({ ...b, id: h + (i + 1) }));
}
const plan = [];
for (const k of Object.keys(res)) {
  const x = { ...res[k], ...(over[k]?.result ? { result: over[k].result } : {}) };
  const shots = (x.shots || []).map(s => [s, D + s, D + 'shots/' + s].find(f => fs.existsSync(f)) || console.log('missing shot', k, s)).filter(Boolean);
  let c = x.comment.startsWith('Retest 2 Jan 2027') ? x.comment : 'Retest 2 Jan 2027 on DMC, real user: ' + x.comment;
  if (over[k]?.add) c += '\n' + over[k].add;
  plan.push({ key: k, result: x.result === 'fixed' ? 'fixed' : x.result === 'back' ? (k.startsWith('PB2B') ? 'keep' : 'reopen') : 'comment', verdict: x.result, comment: c, shots, from: x.from });
}
plan.sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }));
fs.writeFileSync(D + 'plan-retest.json', JSON.stringify(plan, null, 1));
const n = {}; plan.forEach(p => n[p.verdict] = (n[p.verdict] || 0) + 1);
console.log('retest', plan.length, n, 'missing', [...want].filter(k => !res[k]).join(' ') || 'none');
plan.filter(p => p.verdict !== 'fixed').forEach(p => console.log('  ', p.key, p.verdict, '->', p.result));

const OPS = 'KAN-327', M = { A3: ['KAN-16', 'insights-dashboard'], C: ['KAN-13', 'quotes'], D: ['KAN-14', 'documents'], E: ['KAN-16', 'insights-dashboard'], E5: ['KAN-15', 'enquiry'], E6: ['KAN-17', 'content-studio'], E7: ['KAN-17', 'content-studio'], E8: ['KAN-15', 'feedback'],
  A: [OPS, 'operations'], B: [OPS, 'operations'], A8: ['KAN-18', 'workspace-tabs'], B2: ['KAN-6', 'city'], B3: ['KAN-18', 'accessibility'], F1: ['PB2B-4', 'bookings'], F2: ['PB2B-3', 'checkout'], F3: ['KAN-7', 'audit'], M1: ['PB2B-3', 'chauffeur'] };
const related = { A2: 'KAN-599', A3: 'KAN-603', A8: 'KAN-613', B1: 'KAN-642', B4: 'KAN-708', C1: 'KAN-701', C2: 'KAN-691', C3: 'KAN-694', C4: 'KAN-624', D1: 'KAN-586', E6: 'KAN-679', F1: 'PB2B-138', F2: 'PB2B-125', F3: 'KAN-553', M1: 'PB2B-45' };
const fill = { M1: { priority: 'Low', screen: 'Agent portal > Chauffeur > Checkout, payment step and booking page', steps: '1. Agent portal (Sahil Chauhan) > Chauffeur > Dubai, 21 - 22 Apr 2027, 2 adults > Full Day Car with Driver (10 hours) > Book. 2. Look at Travel on the checkout and the payment step. 3. Open booking #000948.', expected: "'2 days' under Travel, as the service line of the same booking says ('21 - 22 Apr 2027, 2 days'). A car hire has no nights.", actual: "'21 - 22 Apr 2027, 1 night' under Travel on the checkout, the payment step and the booking page." } };
const raised = fs.existsSync(D + 'raised.json') ? read('raised.json') : {};
const nb = [];
for (let b of drafts) {
  b = { ...b, ...(fill[b.id] || {}) }; if (raised[b.title]) continue;
  const [epic, label] = M[b.id] || M[b.id[0]];
  const shots = (b.shots || []).map(s => [s, D + s, D + 'shots/' + s].find(f => fs.existsSync(f))).filter(Boolean);
  if (!shots.length || !b.steps || !b.expected || !b.actual || !b.priority || b.title.length > 250) throw Error('incomplete ' + b.id);
  nb.push({ id: b.id, result: 'new', project: b.project, type: 'Bug', epic, priority: b.priority, labels: ['automation', 'retest-2jan', label], summary: b.title,
    description: [`Screen: ${b.screen}`, `Steps: ${b.steps}`, `Expected: ${b.expected}`, `Actual: ${b.actual}`, related[b.id] ? `Related: ${related[b.id]}` : '', 'Found on DMC, 2 Jan 2027, version 1.0.2, during the retest of the Ready for Testing tickets.'].filter(Boolean).join('\n'), shots });
}
fs.writeFileSync(D + 'plan-newbugs.json', JSON.stringify(nb, null, 1));
console.log('new bugs', nb.length); nb.forEach(b => console.log('  ', b.id, b.project, b.epic, b.priority, b.shots.length, '|', b.summary.slice(0, 110)));
