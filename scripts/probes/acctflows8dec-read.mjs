// 8 Dec 2026 READ-ONLY probe for the acctflows API spec: GET only.
import 'dotenv/config';
const BASE = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const tok = (await l.json()).token;
const g = async (p, n = 1500) => { const r = await fetch(BASE + p, { headers: { Authorization: 'Bearer ' + tok } }); console.log('\n==', p, r.status, (await r.text()).slice(0, n)); };
for (const p of process.argv.slice(2)) await g(p, Number(process.env.N || 1500));
