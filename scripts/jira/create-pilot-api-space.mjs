// Creates the Jira space (project) "Pilot-API" (key PAPI) for the API bugs, then lists its work types. Run once.
//   node scripts/jira/create-pilot-api-space.mjs
import 'dotenv/config';
import fs from 'fs';
const cfg = JSON.parse(fs.readFileSync('reports/Jira/jira-structure.json', 'utf8'));
const BASE = cfg.site.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString('base64');
const api = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { Authorization: auth, Accept: 'application/json', ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; } return { ok: r.ok, status: r.status, data: d }; };

const me = (await api('GET', '/rest/api/3/myself')).data;
const exists = await api('GET', '/rest/api/3/project/PAPI');
if (exists.ok) console.log('PAPI already exists:', exists.data.name);
else {
  const r = await api('POST', '/rest/api/3/project', { key: 'PAPI', name: 'Pilot-API', description: 'API test findings (automation), module-wise epics', projectTypeKey: 'software',
    projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-kanban-template', leadAccountId: me.accountId, assigneeType: 'UNASSIGNED' });
  console.log('create project:', r.status, JSON.stringify(r.data).slice(0, 400));
}
const p = await api('GET', '/rest/api/3/project/PAPI?expand=issueTypes');
if (p.ok) console.log('project', p.data.key, p.data.name, 'style:', p.data.style, '| work types:', (p.data.issueTypes || []).map(t => t.name).join(', '));
