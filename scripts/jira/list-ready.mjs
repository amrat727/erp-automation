// Lists every KAN / PB2B issue in "Ready for Testing" with the automated test / screen named in its description.
// Writes reports/Jira/ready-for-testing.json.   node scripts/jira/list-ready.mjs
import 'dotenv/config';
import fs from 'fs';

const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const text = n => !n ? '' : typeof n === 'string' ? n : n.text ? n.text : (n.content || []).map(text).join(n.type === 'paragraph' ? '\n' : '');
const out = [];
let next = null;
do {
  const body = { jql: 'project in (KAN, PB2B) AND status = "Ready for Testing" ORDER BY key', fields: ['summary', 'description', 'labels', 'parent', 'updated', 'comment'], maxResults: 100, ...(next ? { nextPageToken: next } : {}) };
  const r = await fetch(`${BASE}/rest/api/3/search/jql`, { method: 'POST', headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  for (const i of d.issues || []) {
    const desc = text(i.fields.description);
    const comments = (i.fields.comment?.comments || []).map(c => `${c.author?.displayName} ${c.created?.slice(0, 10)}: ${text(c.body).slice(0, 300)}`);
    out.push({ key: i.key, epic: i.fields.parent?.fields?.summary, labels: i.fields.labels, summary: i.fields.summary,
      test: (desc.match(/Automated test:?\**\s*([^|\n]+)/i) || [])[1]?.trim() || '', screen: (desc.match(/Screen:?\**\s*([^|\n]+)/i) || [])[1]?.trim() || '',
      lastComment: comments.at(-1) || '', desc: desc.slice(0, 1500) });
  }
  next = d.nextPageToken;
} while (next);
fs.writeFileSync('reports/Jira/ready-for-testing.json', JSON.stringify(out, null, 1));
for (const o of out) console.log(`${o.key} | ${o.epic} | test: ${o.test || '-'} | last: ${o.lastComment.slice(0, 120)}`);
