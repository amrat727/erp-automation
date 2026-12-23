// Raises validation bugs from a plan JSON ({note?, bugs:[{id,summary,description,priority,epic?,labels?,shots?}]}) in PROJECT (default KAN, parent bug.epic or KAN-7),
// assigned to Sahil, screenshots attached. Skips bugs already in MAP (default reports/Accounts-Validation/jira-map.json).
//   node scripts/jira/raise-accounts-bugs.mjs reports/Accounts-Validation/bugs-23dec.json
import fs from 'fs';
import path from 'path';
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, ''), KEY = process.env.PROJECT || 'KAN';
const SAHIL = '712020:70aa416e-9239-4f68-b1b5-6bfbc12897cc';
const auth = 'Basic ' + Buffer.from(`${env.JIRA_EMAIL}:${env.JIRA_API_TOKEN}`).toString('base64');
const api = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { Authorization: auth, Accept: 'application/json', ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; } return { ok: r.ok, status: r.status, data: d }; };
const adf = text => ({ type: 'doc', version: 1, content: text.split('\n').filter(l => l.trim()).map(l => ({ type: 'paragraph', content: [{ type: 'text', text: l }] })) });
const MAP = process.env.MAP || 'reports/Accounts-Validation/jira-map.json';
const map = fs.existsSync(MAP) ? JSON.parse(fs.readFileSync(MAP, 'utf8')) : { bugs: {} };
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const b of plan.bugs) {
  if (map.bugs[b.id]) continue;
  const desc = b.description + '\n' + (plan.note || 'Found on DMC, 23 Dec 2026, accounts validation run (real-user steps through the ERP screens). Records are realistic and stay in the books.');
  const fields0 = { project: { key: KEY }, issuetype: { name: 'Bug' }, summary: b.summary.slice(0, 254), description: adf(desc), labels: ['automation', ...(b.labels || [])], priority: { name: b.priority } }; const fields = (b.epic || KEY === 'KAN') ? { ...fields0, parent: { key: b.epic || 'KAN-7' } } : fields0;
  let r = await api('POST', '/rest/api/3/issue', { fields: { ...fields, assignee: { accountId: SAHIL } } });
  if (!r.ok && /assignee/i.test(JSON.stringify(r.data))) r = await api('POST', '/rest/api/3/issue', { fields });
  if (!r.ok && /parent/i.test(JSON.stringify(r.data))) { delete fields.parent; r = await api('POST', '/rest/api/3/issue', { fields: { ...fields, assignee: { accountId: SAHIL } } }); }
  if (!r.ok) { console.log('BUG failed', b.id, r.status, JSON.stringify(r.data).slice(0, 300)); continue; }
  const key = r.data.key;
  for (const s of b.shots || []) {
    const fd = new FormData(); fd.append('file', new Blob([fs.readFileSync(s)], { type: 'image/png' }), path.basename(s));
    const a = await fetch(`${BASE}/rest/api/3/issue/${key}/attachments`, { method: 'POST', headers: { Authorization: auth, 'X-Atlassian-Token': 'no-check' }, body: fd });
    if (!a.ok) console.log('  attach failed', s, a.status);
  }
  map.bugs[b.id] = { key, url: `${BASE}/browse/${key}`, summary: b.summary, priority: b.priority };
  fs.writeFileSync(MAP, JSON.stringify(map, null, 1));
  console.log(b.id, '->', key, b.priority, '|', b.summary.slice(0, 90));
}
