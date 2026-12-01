// Helper (not a test): READ-ONLY - markup stored on contracts: Marina Bay hotel vs transfer / excursion contracts.
//   node scripts/probes/probe-contract-markup.mjs
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
await page.goto('/contracts'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
const out = await page.evaluate(async () => {
  const host = [...performance.getEntriesByType('resource')].map(e => e.name).find(u => /pilottest/.test(u));
  const base = host.slice(0, host.indexOf('/', host.indexOf('pilottest')));
  const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const get = async p => (await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } })).json();
  const list = (await get('/suppliers/services/contracts?page=1&pageSize=200&active=true')).items.filter(c => c.status === 2);
  const res = [];
  for (const c of list) {
    const d = await get(`/suppliers/services/contracts/${c.id}`);
    const m = [...new Set((d.rates || []).map(r => `${r.markupType}:${r.markupValue}`))];
    const keys = Object.keys(d).filter(k => /markup|margin|commission|tax/i.test(k)).map(k => `${k}=${JSON.stringify(d[k])}`);
    res.push(`${c.id} ${c.serviceTypeName} | ${c.supplierName} | ${c.contractName} | rate markups ${m.join(',')} | ${keys.join(' ')}`);
  }
  return res;
});
console.log(out.join('\n'));
await browser.close();
