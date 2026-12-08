// 7 Dec 2026 (WRITE, NEW company only - user: "create each and everything with real data"): currencies, countries, states, cities,
// markets, branches, departments, exchange type + rates from data/real-company/core.json. Re-runnable.
import fs from 'fs';
import { api, list, upsert, note } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/core.json', 'utf-8'));
const only = process.argv[2]; const run = s => !only || only.split(',').includes(s);

const cur = {};
if (run('currencies')) {
  const ex = await list('/core/application/currencies');
  for (const c of ex) cur[c.code] = c.id;
  for (const c of D.currencies) cur[c.code] = await upsert('currency', '/core/application/currencies', ex, c.code, { ...c, isActive: true }, 'code');
  console.log('currencies', cur);
}
const ctry = {}, st = {}, city = {};
if (run('region')) {
  let ex = await list('/core/region/countries');
  for (const c of D.countries) ctry[c.code] = await upsert('country', '/core/region/countries', ex, c.code, { ...c, isActive: true }, 'code');
  ex = await list('/core/region/states');
  for (const s of D.states) st[s.country + '/' + s.name] = await upsert('state', '/core/region/states', ex.filter(x => (x.countryId ?? ctry[s.country]) === ctry[s.country]), s.name, { name: s.name, countryId: ctry[s.country], isActive: true });
  ex = await list('/core/region/cities');
  for (const c of D.cities) city[c.code] = await upsert('city', '/core/region/cities', ex, c.code, { code: c.code, name: c.name, countryId: ctry[c.country], stateId: st[c.country + '/' + c.state], isActive: true, images: [] }, 'code');
  ex = await list('/core/region/markets');
  for (const m of D.markets) await upsert('market', '/core/region/markets', ex, m.name, { name: m.name, countryIds: m.countries.map(c => ctry[c]), isActive: true });
  console.log('countries', ctry, 'cities', city);
}
if (run('org')) {
  if (!Object.keys(city).length) for (const c of await list('/core/region/cities')) city[c.code] = c.id;
  let ex = await list('/core/accounts/branches');
  for (const b of D.branches) await upsert('branch', '/core/accounts/branches', ex, b.name, { name: b.name, cityId: city[b.city], address: b.address });
  ex = await list('/core/accounts/departments');
  for (const d of D.departments) await upsert('department', '/core/accounts/departments', ex, d, { name: d });
}
if (run('rates')) {
  if (!Object.keys(cur).length) for (const c of await list('/core/application/currencies')) cur[c.code] = c.id;
  const ex = await list('/accounts/exchangetypes');
  const typeId = await upsert('exchangeType', '/accounts/exchangetypes', ex, D.exchangeType, { name: D.exchangeType, isActive: true });
  const rates = await list('/accounts/exchangerates');
  for (const r of D.exchangeRates) {
    const have = rates.find(x => x.exchangeTypeId === typeId && x.fromCurrencyCode === r.from && x.toCurrencyCode === r.to && x.effectiveDate === D.ratesFrom && x.isActive !== false);
    if (have) { note('exchangeRate', r.from + '>' + r.to, have.id); continue; }
    const res = await api('POST', '/accounts/exchangerates', { exchangeTypeId: typeId, fromCurrencyId: cur[r.from], toCurrencyId: cur[r.to], effectiveDate: D.ratesFrom, rate: r.rate, isActive: true });
    if (res.ok) note('exchangeRate', r.from + '>' + r.to, res.json?.id ?? res.json);
  }
  console.log('rates now:', (await list('/accounts/exchangerates')).map(x => `${x.fromCurrencyCode}>${x.toCurrencyCode} ${x.rate} ${x.effectiveDate}`).join(' | '));
}
