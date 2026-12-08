import { api, list, upsert } from '../scripts/seed/seed-lib.mjs';
const cur = {}; for (const c of await list('/core/application/currencies')) cur[c.code] = c.id;
const branchIds = (await list('/core/accounts/branches')).filter(b => b.isActive !== false).map(b => b.id);
const deptIds = (await list('/core/accounts/departments')).filter(d => d.isActive !== false).map(d => d.id);
const ex = await list('/accounts/chartofaccounts');
for (const [code, name, c] of [['1160', 'Emirates NBD - GBP Account', 'GBP'], ['1170', 'Emirates NBD - SAR Account', 'SAR']])
  console.log(code, await upsert('account', '/accounts/chartofaccounts', ex, code, { code, name, classification: 'Assets', groupId: 86, branchIds, departmentIds: deptIds, currencyIds: [cur[c]], isControlAccount: false, isBankAccount: true, isIcAccount: false, isActive: true }, 'code'));
