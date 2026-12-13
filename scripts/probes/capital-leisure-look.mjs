// 13 Dec 2026 READ-ONLY: Capital Leisure Tickets supplier + its products, service categories, cities.
import { api, list, items } from '../seed/seed-lib.mjs';
const s = (await list('/supplier/suppliers')).filter(x => /capital leisure/i.test(x.name));
console.log('SUPPLIERS', JSON.stringify(s.map(x => ({ id: x.id, name: x.name, code: x.code, status: x.status }))));
const id = s[0]?.id; if (!id) process.exit(1);
const prods = items((await api('GET', `/suppliers/${id}/products`)).json);
console.log('PRODUCTS', prods.length); for (const p of prods) console.log(' ', p.id, p.serviceName, '|', p.serviceTypeName ?? p.serviceTypeId, '| city', p.cityName ?? p.cityId, '| active', p.isActive);
if (prods[0]) console.log('SAMPLE', JSON.stringify((await api('GET', `/suppliers/${id}/products/${prods[0].id}`)).json).slice(0, 2500));
const cats = (await api('GET', `/suppliers/${id}/service-categories`)).json;
console.log('CATS', JSON.stringify(cats).slice(0, 1500));
const cities = await list('/core/region/cities'); console.log('CITIES', cities.map(c => `${c.id}:${c.code}:${c.name}`).join(' | '));
