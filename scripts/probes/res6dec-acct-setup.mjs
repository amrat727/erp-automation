// 6 Dec 2026 (WRITE - company configuration, approved by the user: "Claude sets it up"): Accounting setup for the Sandbox company so agent invoices can be posted.
// Creates 4 account groups, 7 accounts, financial periods 2026 + 2027, then saves Accounts > Accounting Settings (base AED, Default Exchange, FY starts January, posting on).
// Skips anything that already exists (same code / name). Every write is printed.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log, allowWrites: true });
await page.goto('/accountingsettings'); await page.waitForTimeout(9000);
const out = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const h = { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }; const L = [];
  const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); if (m !== 'GET') L.push(`${m} ${p} -> ${r.status} ${t.slice(0, 160)}`); try { return { s: r.status, j: JSON.parse(t) }; } catch { return { s: r.status, j: t }; } };
  const idOf = j => (typeof j === 'number' ? j : j?.id ?? j?.data?.id ?? (typeof j === 'string' && /^\d+$/.test(j) ? Number(j) : null));
  const lk = async p => { const j = (await call('GET', p)).j; return j?.items ?? j; };
  const branches = (await lk('/core/lookups/branches?take=200')) || []; const depts = (await lk('/core/lookups/departments?take=200')) || [];
  const curs = (await lk('/core/lookups/currencies?take=200')) || [];
  L.push('lookups: branches ' + JSON.stringify(branches).slice(0, 200) + ' | depts ' + JSON.stringify(depts).slice(0, 150) + ' | currencies ' + JSON.stringify(curs).slice(0, 250));
  // groups
  const gl = (await call('GET', '/accounts/accountgroup?Page=1&PageSize=500')).j; const groups = gl?.items ?? gl ?? [];
  const G = {};
  for (const [name, cls] of [['Assets', 'Assets'], ['Liabilities', 'Liability'], ['Revenue', 'Revenue'], ['Expenses', 'Expense']]) {
    const ex = groups.find(g => g.name === name && g.isActive !== false);
    G[name] = ex ? ex.id : idOf((await call('POST', '/accounts/accountgroup', { name, groupClass: cls, groupPriority: '1', isActive: true })).j);
  }
  L.push('groups ' + JSON.stringify(G));
  const ids = a => (a || []).map(x => x.id ?? x.value).filter(x => x != null);
  const cl = (await call('GET', '/accounts/chartofaccounts?Page=1&PageSize=500')).j; const accs = cl?.items ?? cl ?? [];
  const A = {};
  for (const [code, name, cls, grp, ctl, bank] of [['1100', 'Accounts Receivable - Agents', 'Assets', 'Assets', true, false], ['1200', 'Bank - Online Payments', 'Assets', 'Assets', false, true], ['2100', 'Accounts Payable - Suppliers', 'Liability', 'Liabilities', true, false], ['3100', 'Retained Earnings', 'Liability', 'Liabilities', false, false], ['4100', 'Sales Revenue', 'Revenue', 'Revenue', false, false], ['5100', 'Cost of Sales', 'Expense', 'Expenses', false, false], ['5900', 'Exchange Gain / Loss', 'Expense', 'Expenses', false, false]]) {
    const ex = accs.find(a => a.code === code);
    A[code] = ex ? ex.id : idOf((await call('POST', '/accounts/chartofaccounts', { code, name, classification: cls, groupId: G[grp], branchIds: ids(branches), departmentIds: ids(depts), currencyIds: ids(curs), isControlAccount: ctl, isBankAccount: bank, isIcAccount: false, isActive: true })).j);
  }
  L.push('accounts ' + JSON.stringify(A));
  for (const year of [2026, 2027]) { const p = (await call('GET', '/accounts/periods?year=' + year)).j; if (!Array.isArray(p) || !p.length || p.every(x => !x.id)) await call('POST', '/accounts/periods/generate', { year }); else L.push('periods ' + year + ' already: ' + p.length); }
  const aed = curs.find(c => /AED/.test(c.code ?? c.name ?? c.label ?? ''))?.id ?? 161;
  const cur = (await call('GET', '/accounts/settings')).j; L.push('settings before: ' + JSON.stringify(cur).slice(0, 300));
  if (Object.values(A).every(Boolean)) await call('PUT', '/accounts/settings', { postingEnabled: true, baseCurrencyId: aed, defaultExchangeTypeId: 1, receivableControlAccountId: A['1100'], payableControlAccountId: A['2100'], defaultRevenueAccountId: A['4100'], defaultCostAccountId: A['5100'], financialYearStartMonth: 1, onlinePaymentsAccountId: A['1200'], retainedEarningsAccountId: A['3100'], exchangeDifferenceAccountId: A['5900'] });
  else L.push('NOT saving settings - an account is missing');
  L.push('settings after: ' + JSON.stringify((await call('GET', '/accounts/settings')).j).slice(0, 400));
  L.push('periods 2026: ' + JSON.stringify((await call('GET', '/accounts/periods?year=2026')).j).slice(0, 200));
  return L;
});
for (const l of out) console.log(l);
await browser.close();
