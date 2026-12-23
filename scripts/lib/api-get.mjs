// READ ONLY: GET any API paths. node scripts/lib/api-get.mjs path1 path2 ...
import 'dotenv/config'; import { request } from '@playwright/test';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '') + '/';
const c0 = await request.newContext({ baseURL: B });
const tok = (await (await c0.post('auth/login', { data: { companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD } })).json()).token;
const api = await request.newContext({ baseURL: B, extraHTTPHeaders: { authorization: 'Bearer ' + tok } });
for (const p of process.argv.slice(2)) { const r = await api.get(p.replace(/^\//, '')); console.log('==', p, r.status()); console.log((await r.text()).slice(0, +(process.env.MAX || 3000))); }
