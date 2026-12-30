// Raises the Operations module bugs of a plan in Jira space KAN (ERP UI), under the "Operations" epic
// (created once if missing), assigned to Sahil, with screenshots attached. Skips bugs already in the map.
//   node scripts/jira/raise-operations-bugs.mjs reports/Operations/bugs-23dec.json
// Plan: { "bugs": [ { "id": "OPS-UI-01", "summary": "...", "priority": "Low|Medium|High", "labels": [...],
//                     "description": "line\nline", "shots": ["reports/.../x.png"],
//                     "project": "PB2B", "parent": "PB2B-4" (both optional, for a B2B portal bug) } ] }
import fs from 'fs';
import path from 'path';
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, ''), KEY = 'KAN';
const SAHIL = '712020:70aa416e-9239-4f68-b1b5-6bfbc12897cc';
const auth = 'Basic ' + Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString('base64');
const api = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { Authorization: auth, Accept: 'application/json', ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; } return { ok: r.ok, status: r.status, data: d }; };
const adf = text => ({ type: 'doc', version: 1, content: text.split('\n').filter(l => l.trim()).map(l => ({ type: 'paragraph', content: [{ type: 'text', text: l }] })) });

const MAP = 'reports/Operations/jira-map.json';
const map = fs.existsSync(MAP) ? JSON.parse(fs.readFileSync(MAP, 'utf8')) : { epic: null, bugs: {} };
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

if (!map.epic) {
  const r = await api('POST', '/rest/api/3/issue', { fields: { project: { key: KEY }, issuetype: { name: 'Epic' }, summary: 'Operations', description: adf('Module epic: Operations (Run-sheet, Resource Dashboard, Equipment, Bulk tools, Allowances, Settings) plus its setup screens Core > Resource and System > Assignment Rules. Built from the "Pilot Operations - solution document" of 21 Dec 2026.') } });
  if (!r.ok) { console.log('EPIC failed', r.status, JSON.stringify(r.data).slice(0, 300)); process.exit(1); }
  map.epic = r.data.key; console.log('epic', map.epic); fs.writeFileSync(MAP, JSON.stringify(map, null, 1));
}
for (const b of plan.bugs) {
  if (map.bugs[b.id]) continue;
  const fields = { project: { key: b.project || KEY }, issuetype: { name: 'Bug' }, summary: b.summary, description: adf(b.description), parent: { key: b.parent || map.epic }, labels: ['automation', ...(b.parent ? [] : ['operations']), ...(b.labels || [])], priority: { name: b.priority } };
  let r = await api('POST', '/rest/api/3/issue', { fields: { ...fields, assignee: { accountId: SAHIL } } });
  if (!r.ok && /assignee/i.test(JSON.stringify(r.data))) r = await api('POST', '/rest/api/3/issue', { fields });
  if (!r.ok) { console.log('BUG failed', b.id, r.status, JSON.stringify(r.data).slice(0, 300)); continue; }
  const key = r.data.key;
  for (const s of b.shots || []) {
    const fd = new FormData();
    fd.append('file', new Blob([fs.readFileSync(s)], { type: /\.pdf$/i.test(s) ? 'application/pdf' : 'image/png' }), path.basename(s));
    const a = await fetch(`${BASE}/rest/api/3/issue/${key}/attachments`, { method: 'POST', headers: { Authorization: auth, 'X-Atlassian-Token': 'no-check' }, body: fd });
    if (!a.ok) console.log('  attach failed', s, a.status);
  }
  map.bugs[b.id] = { key, url: `${BASE}/browse/${key}`, summary: b.summary, priority: b.priority };
  fs.writeFileSync(MAP, JSON.stringify(map, null, 1));
  console.log(b.id, '->', key, b.priority, '|', b.summary);
}
