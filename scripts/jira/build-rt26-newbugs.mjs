// Turns the 26 Dec retest new-bug drafts (rt26/plan-newbugs.json) into a revalidate.mjs plan with epic, priority and labels.
//   DROP='{"A6":1,"B2":1}' node scripts/jira/build-rt26-plan.mjs && node scripts/jira/build-rt26-newbugs.mjs
import fs from 'fs';
const D = 'reports/Jira/rt26/';
const E = { Accounts: 'KAN-7', Supplier: 'KAN-9', Quotes: 'KAN-13', Reservation: 'KAN-14', CRM: 'KAN-15', Insights: 'KAN-16', Operations: 'KAN-327' };
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
for (const [n, k] of Object.entries(E)) if (cfg.epics[n] && cfg.epics[n].key !== k) throw Error(`epic ${n} is ${cfg.epics[n].key}, not ${k}`);
// id -> [epic, priority, labels]
const M = {
  A0: ['Accounts', 'High', ['supplier-invoice', 'currency']], A1: ['Accounts', 'Medium', ['supplier-invoice', 'service-accounts']],
  A2: ['Accounts', 'High', ['agent-invoice', 'vat', 'cancellation']], A3: ['Accounts', 'Medium', ['reports', 'trial-balance']],
  A4: ['Accounts', 'Low', ['audit-history', 'content-studio']], A5: ['Accounts', 'Low', ['audit-history']],
  A7: ['Accounts', 'Low', ['audit-history', 'resources']], A8: ['Accounts', 'Low', ['audit-history', 'enquiries']],
  B0: ['Reservation', 'Medium', ['documents']], B1: ['Reservation', 'High', ['cancellation', 'pilot-business']],
  C0: ['CRM', 'High', ['enquiries', 'email']], C1: ['Quotes', 'Medium', ['valid-until']], C2: ['Quotes', 'Medium', ['valid-until', 'validation']],
  C3: ['Quotes', 'Medium', ['booked-quote']], D0: ['Supplier', 'Medium', ['contracts', 'blocked-supplier']],
  D1: ['Operations', 'Low', ['assignment-rules', 'ui-text']], E0: ['Insights', 'Medium', ['dashboard']], F0: ['CRM', 'Low', ['enquiries']],
};
const drafts = JSON.parse(fs.readFileSync(D + 'plan-newbugs.json', 'utf8'));
const plan = drafts.map(d => {
  const m = M[d.id]; if (!m) throw Error('no mapping for ' + d.id);
  return { id: d.id, result: 'new', summary: d.summary, description: d.description, epic: E[m[0]], priority: m[1], labels: ['automation', 'retest-26dec', ...m[2]], shots: d.shots };
});
fs.writeFileSync(D + 'plan-newbugs-jira.json', JSON.stringify(plan, null, 1));
for (const p of plan) console.log(p.id, p.epic, p.priority, p.shots.length + ' shots |', p.summary.slice(0, 90));
