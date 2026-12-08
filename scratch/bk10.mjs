import { api, items, registry } from '../scripts/seed/seed-lib.mjs';
const P = {};
for (const [k, sid] of Object.entries(registry.supplier)) for (const p of items((await api('GET', `/suppliers/${sid}/products`)).json)) P[p.id] = k + ' :: ' + p.serviceName;
console.log(JSON.stringify(P));
const pax = (a, c = 0) => ({ adults: a, children: c, teens: 0, infants: 0, extraBeds: 0 });
for (const name of ['DXB Airport to Dubai Hotel - Private Sedan', 'Evening Desert Safari with BBQ Dinner', 'UAE Tourist Visa - 30 Days Single Entry', 'Burj Khalifa At the Top']) {
  const id = Object.keys(P).find(i => P[i].includes(name));
  const r = await api('POST', '/reservations/451/itinerary/contracted/rates', { supplierProductId: +id, serviceDate: '2027-01-13', pax: pax(2), quantity: 1 });
  console.log(name, JSON.stringify(r.json.contracts?.map(c => c.rates.filter(x => x.supplierProductId == id).map(x => [x.available, x.reason, x.cost, x.sell])) ?? r.json).slice(0, 300));
}
