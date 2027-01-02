// Reads every ticket of a retest plan back from Jira: status, assignee, last comment.
//   node scripts/jira/readback-retest.mjs <plan-retest.json> "Retest 2 Jan 2027" [--before]   (--before: only list statuses)
import 'dotenv/config';
import fs from 'fs';
const [, , PLAN, HEAD] = process.argv, BEFORE = process.argv.includes('--before');
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const text = n => !n ? '' : typeof n === 'string' ? n : n.text ? n.text : (n.content || []).map(text).join('');
const want = { fixed: ['Complete'], reopen: ['Reopened'], keep: ['Ready for Testing'], comment: ['Ready for Testing'] };
const plan = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
let bad = 0; const count = {};
for (const p of plan) {
  const r = await fetch(`${BASE}/rest/api/3/issue/${p.key}?fields=status,assignee,comment`, { headers: { Authorization: auth, Accept: 'application/json' } });
  const d = await r.json();
  const st = d.fields?.status?.name, who = d.fields?.assignee?.displayName;
  const mine = (d.fields?.comment?.comments ?? []).filter(c => text(c.body).startsWith(HEAD)).length;
  count[st] = (count[st] || 0) + 1;
  if (BEFORE) { if (st !== 'Ready for Testing' || mine) console.log(`${p.key} ${p.result} now "${st}" | retest comments: ${mine}`); continue; }
  const ok = want[p.result].includes(st) && mine === 1 && (p.result === 'fixed' || p.result === 'comment' || /Sahil/.test(who || ''));
  if (!ok) { bad++; console.log(`BAD ${p.key} ${p.result} -> ${st} | ${who} | retest comments: ${mine}`); }
}
console.log(JSON.stringify(count), BEFORE ? '' : bad ? `${bad} problem(s)` : `all ${plan.length} OK`);
