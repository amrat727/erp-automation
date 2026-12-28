// Reads every ticket of reports/Jira/rt28/plan-retest.json back from Jira: status, assignee, last comment.
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const text = n => !n ? '' : typeof n === 'string' ? n : n.text ? n.text : (n.content || []).map(text).join('');
const want = { fixed: ['Complete'], reopen: ['Reopened'], keep: ['Ready for Testing'], comment: ['Ready for Testing'] };
const plan = JSON.parse(fs.readFileSync('reports/Jira/rt28/plan-retest.json', 'utf8'));
let bad = 0;
for (const p of plan) {
  const r = await fetch(`${BASE}/rest/api/3/issue/${p.key}?fields=status,assignee,comment`, { headers: { Authorization: auth, Accept: 'application/json' } });
  const d = await r.json();
  const st = d.fields?.status?.name, who = d.fields?.assignee?.displayName, last = text(d.fields?.comment?.comments?.at(-1)?.body);
  const ok = want[p.result].includes(st) && last.startsWith('Retest 28 Dec 2026') && (p.result === 'fixed' || p.result === 'comment' || /Sahil/.test(who || ''));
  if (!ok) bad++;
  console.log(`${ok ? 'OK ' : 'BAD'} ${p.key} ${p.result} -> ${st} | ${who} | ${last.slice(0, 40)}`);
}
console.log(bad ? `${bad} problem(s)` : 'all OK');
