// READ ONLY: GET-only API snapshot of accounting state. Usage: node api-snap.mjs <label>
import 'dotenv/config'; import { request } from '@playwright/test'; import fs from 'fs';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '') + '/';
const c0 = await request.newContext({ baseURL: B });
const lr = await c0.post('auth/login', { data: { companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD } });
const tok = (await lr.json()).token; if (!tok) throw Error('login ' + lr.status());
const api = await request.newContext({ baseURL: B, extraHTTPHeaders: { authorization: 'Bearer ' + tok } });
const J = async p => { const r = await api.get(p); const t = await r.text(); try { return JSON.parse(t); } catch { return { status: r.status(), text: t.slice(0, 300) }; } };
const label = process.argv[2] || 'before';
const S = {};
for (const [k, p] of [
  ['settings', 'accounts/settings'], ['periods2026', 'accounts/periods?year=2026'], ['coa', 'accounts/chartofaccounts?Page=1&PageSize=1000'],
  ['tbDec', 'accounts/reports/trial-balance?from=2026-12-01&to=2026-12-31'], ['tbYTD', 'accounts/reports/trial-balance?from=2026-01-01&to=2026-12-31'],
  ['tbAll', 'accounts/reports/trial-balance?from=2026-01-01&to=2027-12-31'],
  ['pnl', 'accounts/reports/profit-and-loss?from=2026-01-01&to=2026-12-31'], ['bs', 'accounts/reports/balance-sheet?from=2026-01-01&to=2026-12-31'],
  ['gl', 'accounts/reports/general-ledger?from=2026-12-01&to=2026-12-31'],
  ['partyAgents', 'accounts/reports/party-balances?partyType=1&asOf=2026-12-31'], ['partySuppliers', 'accounts/reports/party-balances?partyType=2&asOf=2026-12-31'],
  ['ageingAgents', 'accounts/reports/ageing?partyType=1&asOf=2026-12-31'], ['ageingSuppliers', 'accounts/reports/ageing?partyType=2&asOf=2026-12-31'],
  ['journals', 'accounts/journals?page=1&pageSize=200'], ['unposted', 'accounts/journals/unposted-money'],
  ['agentInv', 'accounts/agent-invoices?page=1&pageSize=200'], ['supInv', 'accounts/supplier-invoices?page=1&pageSize=200'],
  ['refunds', 'accounts/refund-payouts?page=1&pageSize=200'], ['bankRecon', 'accounts/bank-reconciliation?page=1&pageSize=50'],
  ['recurring', 'accounts/recurring-journals?page=1&pageSize=50'], ['tax', 'accounts/tax?Page=1&PageSize=100'], ['taxdetail', 'accounts/taxdetail?Page=1&PageSize=100'],
  ['exchtypes', 'accounts/exchangetypes?Page=1&PageSize=100'],
]) { S[k] = await J(p); console.log(k, JSON.stringify(S[k]).length, JSON.stringify(S[k]).slice(0, 160)); }
fs.writeFileSync(`scratch/acct22/snap-${label}.json`, JSON.stringify(S, null, 1));
