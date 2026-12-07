// Read-only: QA suppliers that are still active (status / isActive) after the 7 Dec runs.
import 'dotenv/config';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(`${B}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const { token } = await l.json(); const H = { Authorization: `Bearer ${token}` };
const d = await (await fetch(`${B}/supplier/suppliers?page=1&pageSize=1000`, { headers: H })).json();
const items = d.items || []; console.log('total', d.totalCount, 'loaded', items.length);
const qa = items.filter(s => /^\s*QA Auto/.test(s.name) && (s.isActive || s.status !== 3));
console.log('QA suppliers not retired:', qa.length); for (const s of qa) console.log(' ', s.id, s.code, s.statusName, s.isActive, s.name);
