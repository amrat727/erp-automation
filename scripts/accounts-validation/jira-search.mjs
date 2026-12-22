import fs from 'fs';
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8')); const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString('base64');
for (const term of process.argv.slice(2)) {
  const jql = `project in (KAN, PAPI) AND text ~ "${term}" ORDER BY created DESC`;
  const r = await fetch(`${BASE}/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=8&fields=summary,status`, { headers: { Authorization: auth, Accept: 'application/json' } });
  const d = await r.json(); console.log('##', term, r.status); (d.issues || []).forEach(i => console.log('  ', i.key, '[' + i.fields.status.name + ']', i.fields.summary.slice(0, 110)));
}
