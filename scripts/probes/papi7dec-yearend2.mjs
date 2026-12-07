// Read-only: year-end status and journal 159 detail.
import 'dotenv/config';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(`${B}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const { token } = await l.json(); const H = { Authorization: `Bearer ${token}` };
for (const p of ['/accounts/year-end/2026', '/accounts/year-end/2025', '/accounts/journals/159']) { const r = await fetch(B + p, { headers: H }); console.log(r.status, p, (await r.text()).slice(0, 1500)); }
