import { api, items } from '../scripts/seed/seed-lib.mjs';
const prods = items((await api('GET', '/suppliers/403/products')).json);
console.log(prods.map(p => p.id + ' ' + p.serviceName).join(' | '));
const st = (await api('GET', '/reservations/statuses')).json; console.log('statuses', JSON.stringify(st).slice(0, 400));
const acc = items((await api('GET', '/accounts/chartofaccounts?Page=1&PageSize=200')).json).filter(a => a.isBankAccount).map(a => a.id + ' ' + a.code + ' ' + a.name); console.log('banks', acc);
const s = (await api('GET', '/accounts/settings')).json; console.log('settings', JSON.stringify(s).slice(0, 300));
