// READ ONLY: pull every report API (to 31 Dec 2026) + every journal with lines -> after-*.json
import 'dotenv/config'; import { request } from '@playwright/test'; import fs from 'fs';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '') + '/';
const c0 = await request.newContext({ baseURL: B });
const tok = (await (await c0.post('auth/login', { data: { companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD } })).json()).token;
const api = await request.newContext({ baseURL: B, extraHTTPHeaders: { authorization: 'Bearer ' + tok }, timeout: 120000 });
const J = async p => { const r = await api.get(p); const t = await r.text(); try { return JSON.parse(t); } catch { return { status: r.status(), text: t.slice(0, 300) }; } };
const F = '2026-01-01', T = process.env.TO || '2026-12-31';
const R = {};
for (const [k, p] of [['tb', `accounts/reports/trial-balance?from=${F}&to=${T}`], ['tbPL', `accounts/reports/trial-balance?from=${F}&to=${T}&excludeYearEnd=true`],
  ['ageAgents', `accounts/reports/ageing?partyType=1&asOf=${T}`], ['ageSuppliers', `accounts/reports/ageing?partyType=2&asOf=${T}`],
  ['profitability', `accounts/reports/profitability?from=${F}&to=${T}&groupBy=3`], ['dayBook', `accounts/reports/day-book?from=${F}&to=${T}`],
  ['cashBook', `accounts/reports/cash-book?from=${F}&to=${T}`], ['sales', `accounts/reports/sales-register?from=${F}&to=${T}`],
  ['purchase', `accounts/reports/purchase-register?from=${F}&to=${T}`], ['vat', `accounts/reports/vat-return?from=${F}&to=${T}`],
  ['bookingProfit1', `accounts/reports/booking-profit?from=${F}&to=${T}&basis=1`], ['bookingProfit2', `accounts/reports/booking-profit?from=${F}&to=${T}&basis=2`],
  ['agentInv', 'accounts/agent-invoices?page=1&pageSize=500'], ['supInv', 'accounts/supplier-invoices?page=1&pageSize=500'], ['coa', 'accounts/chartofaccounts?Page=1&PageSize=1000']]) {
  R[k] = await J(p); console.log(k, JSON.stringify(R[k]).length);
}
fs.writeFileSync(`scratch/acct22/after-reports.json`, JSON.stringify(R, null, 1));
const ids = []; for (let pg = 1; pg < 50; pg++) { const j = await J(`accounts/journals?page=${pg}&pageSize=100`); const it = j.items || []; ids.push(...it.map(x => x.id)); if (it.length < 100) break; }
console.log('journals', ids.length);
const JR = []; for (const id of ids) { JR.push(await J(`accounts/journals/${id}`)); }
fs.writeFileSync(`scratch/acct22/after-journals.json`, JSON.stringify(JR));
console.log('saved', JR.length, 'bad', JR.filter(j => !j.header).length);
