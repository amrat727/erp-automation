// Prints summary, status and description of the given issues (read-only).   node scripts/jira/describe.mjs KAN-249 KAN-250
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const text = n => !n ? '' : typeof n === 'string' ? n : n.text ? n.text : (n.content || []).map(text).join(['paragraph', 'listItem', 'heading'].includes(n.type) ? '\n' : '');
for (const k of process.argv.slice(2)) {
  const r = await (await fetch(`${BASE}/rest/api/3/issue/${k}?fields=summary,status,description`, { headers: { Authorization: auth, Accept: 'application/json' } })).json();
  console.log(`\n=== ${k} | ${r.fields?.status?.name} | ${r.fields?.summary}\n${text(r.fields?.description).replace(/\n+/g, '\n').slice(0, +(process.env.MAX || 2500))}`);
}
