// Prints the full last comment of the given issues.   node scripts/jira/comments.mjs KAN-178 KAN-179 ...
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const text = n => !n ? '' : typeof n === 'string' ? n : n.text ? n.text : (n.content || []).map(text).join(['paragraph', 'listItem', 'heading'].includes(n.type) ? '\n' : '');
for (const k of process.argv.slice(2)) {
  const r = await (await fetch(`${BASE}/rest/api/3/issue/${k}/comment?orderBy=-created&maxResults=1`, { headers: { Authorization: auth, Accept: 'application/json' } })).json();
  console.log(`\n=== ${k}\n${text(r.comments?.[0]?.body).replace(/\n+/g, '\n').slice(0, 2500)}`);
}
