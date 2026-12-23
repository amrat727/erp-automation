// Adds a plain-text comment to one issue:   node scripts/jira/add-comment.mjs PAPI-189 path/to/comment.txt
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const [key, file] = process.argv.slice(2);
const text = fs.readFileSync(file, 'utf8');
const body = { body: { type: 'doc', version: 1, content: text.split('\n').filter(l => l.trim()).map(l => ({ type: 'paragraph', content: [{ type: 'text', text: l }] })) } };
const r = await fetch(`${BASE}/rest/api/3/issue/${key}/comment`, { method: 'POST', headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
console.log(key, r.status, r.ok ? 'comment added' : (await r.text()).slice(0, 300));
