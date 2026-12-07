// Lists PAPI issues assigned to the REST user (currentUser) or in "Ready for Testing" (not Done).
// Writes reports/Jira/papi-ready.json.   node scripts/jira/list-papi-ready.mjs
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const text = n => !n ? '' : typeof n === 'string' ? n : n.text ? n.text : (n.content || []).map(text).join(n.type === 'paragraph' ? '\n' : '');
const out = []; let next = null;
do {
  const body = { jql: 'project = PAPI AND issuetype != Epic AND (assignee = currentUser() OR status = "Ready for Testing") AND statusCategory != Done ORDER BY key', fields: ['summary', 'description', 'labels', 'parent', 'status', 'assignee', 'comment'], maxResults: 100, ...(next ? { nextPageToken: next } : {}) };
  const r = await fetch(`${BASE}/rest/api/3/search/jql`, { method: 'POST', headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json(); if (!r.ok) { console.error(r.status, JSON.stringify(d)); process.exit(1); }
  for (const i of d.issues || []) {
    const desc = text(i.fields.description);
    const comments = (i.fields.comment?.comments || []).map(c => `${c.author?.displayName} ${c.created?.slice(0, 10)}: ${text(c.body).slice(0, 600)}`);
    out.push({ key: i.key, status: i.fields.status?.name, assignee: i.fields.assignee?.displayName, epic: i.fields.parent?.fields?.summary, labels: i.fields.labels, summary: i.fields.summary,
      test: (desc.match(/Automated test:?\**\s*([^|\n]+)/i) || [])[1]?.trim() || '', lastComment: comments.at(-1) || '', desc: desc.slice(0, 2000) });
  }
  next = d.nextPageToken;
} while (next);
fs.writeFileSync('reports/Jira/papi-ready.json', JSON.stringify(out, null, 1));
console.log('count', out.length);
for (const o of out) console.log(`${o.key} | ${o.status} | ${o.assignee} | ${o.epic} | ${o.summary.slice(0, 90)} | test: ${o.test || '-'}`);
