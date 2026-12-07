// Read-only: payment settings of the QA agent used by the 7 Dec run + the company gateways.
import 'dotenv/config';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(`${B}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const { token } = await l.json(); const H = { Authorization: `Bearer ${token}` };
const id = process.argv[2] || 576;
for (const p of [`/agent/agents/${id}`, `/agent/agents/${id}/payment-settings`]) { const r = await fetch(B + p, { headers: H }); console.log(r.status, p, (await r.text()).slice(0, 900)); }
