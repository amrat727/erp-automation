// READ-ONLY: time GET /supplier/suppliers/{id} (PAPI-176 retest). node scripts/supplier-validation/timing.mjs 548 602
import 'dotenv/config'; import { request } from '@playwright/test';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '') + '/';
const c0 = await request.newContext({ baseURL: B });
const tok = (await (await c0.post('auth/login', { data: { companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD } })).json()).token;
const api = await request.newContext({ baseURL: B, extraHTTPHeaders: { authorization: 'Bearer ' + tok }, timeout: 180000 });
for (const id of process.argv.slice(2)) for (let i = 0; i < 2; i++) { const t = Date.now(); const r = await api.get('supplier/suppliers/' + id).catch(e => ({ status: () => 'ERR ' + e.message.slice(0, 80) }));
  console.log(id, 'try', i + 1, r.status(), ((Date.now() - t) / 1000).toFixed(1) + ' s'); }
