// 8 Dec 2026 verify acctflows agent findings F1-F4. F2 posts one 1.00 journal and reverses it at once.
import 'dotenv/config';
const BASE = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const tok = (await l.json()).token;
const H = { Authorization: 'Bearer ' + tok, 'content-type': 'application/json' };
const call = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t }; };
// F1 evidence: journals 214, 215, 216
for (const id of [214, 215, 216]) { const r = await call('GET', `/accounts/journals/${id}`); const j = r.j.header ?? r.j; console.log('F1', id, r.s, j.number, 'reversalOfId', j.reversalOfId, 'reversedById', j.reversedById, 'narr', String(j.narration).slice(0, 60)); }
// F3 / F4
const f3 = await call('GET', '/accounts/bank-reconciliation?accountId=2'); console.log('F3', f3.s, f3.t.slice(0, 160));
const f4 = await call('GET', '/accounts/revaluation/preview'); console.log('F4', f4.s, f4.t.slice(0, 160));
// F2: rate 0 with USD (160)
const body = { entryDate: '2026-12-08', narration: 'QA Auto API verify rate 0', currencyId: 160, exchangeRate: 0, lines: [{ accountId: 2, debit: 1, credit: 0 }, { accountId: 5, debit: 0, credit: 1 }] };
const f2 = await call('POST', '/accounts/journals', body); console.log('F2', f2.s, f2.t.slice(0, 400));
const id = f2.j?.header?.id;
if (f2.s === 200 && id) { const rv = await call('POST', `/accounts/journals/${id}/reverse`, { date: '2026-12-08', reason: 'QA Auto API verify cleanup' }); console.log('F2 reversed', rv.s, rv.t.slice(0, 120)); }
