// 8 Dec 2026 (READ-ONLY, NEW company): what a hotel contract needs - service type ids, occupancies, meal plans, rooms of W Abu Dhabi; plus the shape of existing contracts.
import { api, list, registry } from '../seed/seed-lib.mjs';
const types = await list('/core/product/types');
console.log('TYPES', types.map(t => `${t.id}:${t.name}`).join(' | '));
const sup = (await api('GET', '/suppliers/398')).json;
console.log('SUP keys', Object.keys(sup).join(','));
console.log('SUP types', JSON.stringify(sup.productTypes ?? sup.productTypeIds ?? sup.serviceTypes)?.slice(0, 400));
const hotel = types.find(t => t.name === 'Hotel').id;
for (const p of ['occupancies', 'meal-plans', 'contracts', 'allotments', 'promotions']) {
  const r = await api('GET', `/suppliers/398/service-types/${hotel}/${p}`); console.log(p, r.status, JSON.stringify(r.json).slice(0, 700));
}
const prods = (await api('GET', '/suppliers/398/products')).json; console.log('PRODUCTS', JSON.stringify(prods).slice(0, 900));
const all = await list('/suppliers/services/contracts'); console.log('ALL CONTRACTS (DMC)', all.length);
