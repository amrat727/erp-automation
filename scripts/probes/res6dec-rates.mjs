// 6 Dec 2026 (READ-ONLY): exchange rates (AED<->USD), agent 6 currencies, reservation 22 (USD) money, audit entries of reservation 22. GET only.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/reservations/22'); await page.waitForTimeout(9000);
const r = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const g = async p => { const x = await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } }); const t = await x.text(); try { return JSON.parse(t); } catch { return x.status + ' ' + t.slice(0, 200); } };
  return { rates: await g('/accounts/exchangerates?Page=1&PageSize=100'), types: await g('/accounts/exchangetypes'), cur6: await g('/agent/agents/6/currencies'),
    res: await g('/reservations/22'), itin: await g('/reservations/22/itinerary'), tx: await g('/reservations/22/transactions'),
    audit: await g('/core/audit?EntityName=Reservation&EntityId=22&Page=1&PageSize=20'), audit2: await g('/core/audit?Page=1&PageSize=3') };
});
const short = o => JSON.stringify(o).slice(0, 1400);
const items = x => x?.items ?? x;
console.log('RATES:', short((items(r.rates) || []).map?.(x => `${x.exchangeTypeName}: ${x.fromCurrencyCode}->${x.toCurrencyCode} ${x.rate} from ${x.effectiveDate} active ${x.isActive}`) ?? r.rates));
console.log('TYPES:', short(r.types));
console.log('AGENT 6 CURRENCIES:', short(r.cur6));
console.log('RES 22:', short({ cur: r.res.currencyCode, exch: r.res.exchangeTypeName, agent: r.res.agentName, arrival: r.res.arrivalDate }));
console.log('ITIN 22:', short(r.itin));
console.log('TX 22:', short(r.tx));
console.log('AUDIT 22:', short(r.audit));
console.log('AUDIT sample:', short(r.audit2));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
