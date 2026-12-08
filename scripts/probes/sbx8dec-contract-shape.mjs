// 8 Dec 2026 (READ-ONLY, Sandbox): the fullest hotel contract the UI has saved, to copy its field values (enums, meal plan codes).
import { api, list } from '../seed/seed-lib.mjs';
const all = await list('/suppliers/services/contracts');
console.log('contracts', all.length, all[0] && Object.keys(all[0]).join(','));
let best = null, score = -1;
for (const c of all.slice(0, 400)) {
  const d = (await api('GET', `/suppliers/services/contracts/${c.id}`)).json; if (!d || !d.rates) continue;
  const s = ['rates', 'cancellationPolicies', 'mealSupplements', 'otherSupplements', 'childPolicies', 'paymentPolicies'].reduce((a, k) => a + (d[k]?.length ? 1 : 0), 0) * 10 + (d.rates.some(r => r.roomTypeId) ? 5 : 0);
  if (s > score) { score = s; best = d; }
}
console.log(JSON.stringify(best, null, 1).slice(0, 6000));
