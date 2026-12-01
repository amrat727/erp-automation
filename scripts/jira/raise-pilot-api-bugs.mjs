// Creates the module epics and raises the bugs of a plan in Jira space PAPI (Pilot-API). Skips bugs already in the map.
//   node scripts/jira/raise-pilot-api-bugs.mjs reports/Jira/pilot-api-bugs-plan-30nov.json
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, ''), KEY = 'PAPI';
const SAHIL = '712020:70aa416e-9239-4f68-b1b5-6bfbc12897cc';
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const api = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { Authorization: auth, Accept: 'application/json', ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; } return { ok: r.ok, status: r.status, data: d }; };
const adf = text => ({ type: 'doc', version: 1, content: text.split('\n').filter(l => l.trim()).map(l => ({ type: 'paragraph', content: [{ type: 'text', text: l }] })) });

const MAP = 'reports/Jira/pilot-api-map.json';
const map = fs.existsSync(MAP) ? JSON.parse(fs.readFileSync(MAP, 'utf8')) : { epics: {}, bugs: {} };
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

for (const name of plan.epics) {
  if (map.epics[name]) continue;
  const r = await api('POST', '/rest/api/3/issue', { fields: { project: { key: KEY }, issuetype: { name: 'Epic' }, summary: name, description: adf(`Module epic: ${name}. API findings of the automated API suite (tests/api) for this module.`) } });
  if (!r.ok) { console.log('EPIC failed', name, r.status, JSON.stringify(r.data).slice(0, 300)); continue; }
  map.epics[name] = r.data.key; console.log('epic', r.data.key, name);
}
for (const b of plan.bugs) {
  if (map.bugs[b.id]) continue;
  const fields = { project: { key: KEY }, issuetype: { name: 'Bug' }, summary: b.summary, description: adf(b.description), parent: { key: map.epics[b.epic] }, labels: b.labels, priority: { name: b.priority } };
  let r = await api('POST', '/rest/api/3/issue', { fields: { ...fields, assignee: { accountId: SAHIL } } });
  if (!r.ok && /assignee/i.test(JSON.stringify(r.data))) { r = await api('POST', '/rest/api/3/issue', { fields }); if (r.ok) console.log('  (Sahil is not assignable in PAPI yet - left unassigned)'); }
  if (!r.ok) { console.log('BUG failed', b.id, r.status, JSON.stringify(r.data).slice(0, 300)); continue; }
  map.bugs[b.id] = { key: r.data.key, url: `${BASE}/browse/${r.data.key}`, epic: map.epics[b.epic], module: b.epic };
  console.log(b.id, '->', r.data.key, `[${b.epic}] ${b.priority}`);
}
fs.writeFileSync(MAP, JSON.stringify(map, null, 1));
