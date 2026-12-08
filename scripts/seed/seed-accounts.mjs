// 7 Dec 2026 (WRITE, NEW company only): account groups, chart of accounts, taxes, financial periods, accounting settings
// from data/real-company/accounts.json. Re-runnable (same code / name reused). Settings are saved only when every account exists.
import fs from 'fs';
import { api, list, upsert, items } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/accounts.json', 'utf-8'));
const cur = {}; for (const c of await list('/core/application/currencies')) cur[c.code] = c.id;
const branchIds = (await list('/core/accounts/branches')).filter(b => b.isActive !== false).map(b => b.id);
const deptIds = (await list('/core/accounts/departments')).filter(d => d.isActive !== false).map(d => d.id);
const G = {}; let ex = await list('/accounts/accountgroup');
for (const g of D.groups) G[g.name] = await upsert('accountGroup', '/accounts/accountgroup', ex, g.name, { name: g.name, groupClass: g.class, groupPriority: g.priority, isActive: true });
const cls = Object.fromEntries(D.groups.map(g => [g.name, g.class]));
const A = {}; ex = await list('/accounts/chartofaccounts');
for (const [code, name, group, o] of D.accounts)
  A[code] = await upsert('account', '/accounts/chartofaccounts', ex, code, { code, name, classification: cls[group], groupId: G[group], branchIds, departmentIds: deptIds, currencyIds: (o.currencies || Object.keys(cur)).map(c => cur[c]), isControlAccount: !!o.control, isBankAccount: !!o.bank, isIcAccount: false, isActive: true }, 'code');
ex = await list('/accounts/tax');
for (const t of D.taxes) await upsert('tax', '/accounts/tax', ex, t.name, { name: t.name, factor: t.factor, taxInAccountId: A[t.in], taxOutAccountId: A[t.out], withHold: false, central: false, include: false, taxSeq: t.seq, taxType: t.taxType, isActive: true });
for (const year of D.periodYears) { const p = items((await api('GET', '/accounts/periods?year=' + year)).json); if (!p.length) await api('POST', '/accounts/periods/generate', { year }); else console.log('periods', year, 'already', p.length); }
const S = D.settings; const need = [S.receivable, S.payable, S.revenue, S.cost, S.online, S.retained, S.exchange];
const type = (await list('/accounts/exchangetypes')).find(t => t.name === 'Corporate Rate');
if (need.every(c => A[c]) && type) await api('PUT', '/accounts/settings', { postingEnabled: true, baseCurrencyId: cur[S.base], defaultExchangeTypeId: type.id, receivableControlAccountId: A[S.receivable], payableControlAccountId: A[S.payable], defaultRevenueAccountId: A[S.revenue], defaultCostAccountId: A[S.cost], financialYearStartMonth: S.fyStartMonth, onlinePaymentsAccountId: A[S.online], retainedEarningsAccountId: A[S.retained], exchangeDifferenceAccountId: A[S.exchange] });
else console.log('NOT saving settings - missing', need.filter(c => !A[c]), type ? '' : 'exchange type');
console.log('groups', Object.keys(G).length, 'accounts', Object.values(A).filter(Boolean).length, '/', D.accounts.length);
console.log('settings:', JSON.stringify((await api('GET', '/accounts/settings')).json.labels));
