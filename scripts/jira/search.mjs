// Read-only Jira search.  JQL='project in (KAN,PB2B,PAPI) AND text ~ "markup"' node scripts/jira/search.mjs
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const r = await fetch(`${BASE}/rest/api/3/search/jql`, { method: 'POST', headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ jql: process.env.JQL, fields: ['summary', 'status'], maxResults: 100 }) });
const d = await r.json(); if (!d.issues) console.log(JSON.stringify(d).slice(0, 400));
for (const i of d.issues || []) console.log(i.key, '|', i.fields.status.name, '|', i.fields.summary);
