// Turns the verified owner-rule results (reports/Jira/rt2jan/owner-<GROUP>.json) into a plan for revalidate.mjs.
//   node scripts/jira/build-owner-rules-plan.mjs R        then: node scripts/jira/revalidate.mjs reports/Jira/rt2jan/plan-owner-R.json [--dry-run]
import fs from 'fs';
const g = process.argv[2], d = 'reports/Jira/rt2jan/';
const WHERE = { // question number -> [epic, label]
  1: ['KAN-11', 'contracts'], 3: ['KAN-327', 'assignment-rules'], 4: ['KAN-327', 'bulk-close'], 14: ['KAN-13', 'quotes'], 17: ['PB2B-4', 'bookings'], 20: ['KAN-327', 'bulk-close'],
  21: ['KAN-14', 'pricing'], 22: ['KAN-327', 'assignment-rules'], 23: ['KAN-327', 'assignment-rules'], 28: ['KAN-327', 'run-sheet'], 29: ['KAN-327', 'run-sheet'], 56: ['KAN-13', 'quotes'],
  63: ['KAN-14', 'status'], 65: ['KAN-14', 'invoiced-booking'], 71: ['KAN-14', 'child-age'], 75: ['KAN-14', 'on-hold-agent'], 76: ['KAN-10', 'agent-status'], 77: ['KAN-10', 'credit-limit'],
  86: ['KAN-14', 'allotment'], 87: ['PB2B-3', 'agent-credit'], 88: ['KAN-9', 'allotment'], 95: ['KAN-9', 'child-policy'], 100: ['KAN-7', 'price-rules'], 102: ['KAN-14', 'transfers'],
  105: ['KAN-15', 'enquiry'], 106: ['KAN-15', 'enquiry'], 107: ['KAN-14', 'dates'], 109: ['PB2B-4', 'cancellation'], 111: ['KAN-14', 'dates'], 112: ['KAN-14', 'currency'], 113: ['KAN-14', 'voucher'],
  114: ['PB2B-3', 'checkout'], 126: ['KAN-14', 'currency'], 128: ['KAN-327', 'run-sheet'], 133: ['KAN-17', 'login-slider'] };
const plan = JSON.parse(fs.readFileSync(`${d}owner-${g}.json`, 'utf8')).filter(x => x.verdict === 'bug' && !x.knownKey).map(x => {
  const [epic, label] = WHERE[x.n], project = epic.split('-')[0];
  for (const s of x.shots) if (!fs.existsSync(s)) throw new Error('missing ' + s);
  return { id: `OWN-${x.n}`, result: 'new', project, type: 'Bug', epic, priority: x.priority, labels: ['automation', 'owner-rule-2jan', label], summary: x.summary, description: x.description, shots: x.shots };
});
fs.writeFileSync(`${d}plan-owner-${g}.json`, JSON.stringify(plan, null, 1)); for (const p of plan) console.log(p.id, p.epic, p.priority, p.summary.length, p.summary);
