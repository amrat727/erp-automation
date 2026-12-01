// Helper (not a test): READ-ONLY - how Product Search sells NON-accommodation contracts (Activity = excursion, Transfer).
// Only search POSTs go through. Also reads the excursion / transfer contract details (rates) from the API.
//   node scripts/probes/probe-activity-transfer-search.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const log = [];
const { browser, page } = await open({ log, allow: /\/(hotel|activity|activities|excursion|transfer|flight)s?\/search|search/i });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
fs.mkdirSync('screenshots/supplier-effects', { recursive: true });
let base = '';
const searches = [];
page.on('request', r => { const u = r.url(); const i = u.indexOf('pilottest'); if (i > 0 && !base) base = u.slice(0, u.indexOf('/', i)); if (r.method() === 'POST' && /search/i.test(u)) searches.push(`${u.slice(u.indexOf('/', i))} ${(r.postData() || '').slice(0, 500)}`); });
const get = p => page.evaluate(async ([b, p]) => { const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const r = await fetch(b + p, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } }); return r.ok ? r.json() : { status: r.status }; }, [base, p]);

await page.goto('/contracts'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
for (const id of [20, 16, 14, 15, 11]) {
  const c = await get(`/suppliers/services/contracts/${id}`);
  console.log(`contract ${id}:`, JSON.stringify(c).slice(0, 1400));
}

async function start(tab) {
  await page.goto('/product-search');
  await page.waitForTimeout(5000);
  if (await page.getByRole('heading', { name: 'Select an agent to continue' }).isVisible().catch(() => false)) {
    await page.locator('main').getByRole('combobox').first().click({ timeout: 90000 });
    await page.keyboard.type('QA Auto B2B Agent', { delay: 20 });
    await page.getByRole('option', { name: /QA Auto B2B Agent/ }).first().click({ timeout: 30000 });
    await page.getByRole('button', { name: 'Continue' }).last().click();
  }
  await page.getByRole('button', { name: tab, exact: true }).click({ timeout: 60000 });
  await page.waitForTimeout(2500);
  console.log(`\n[${tab}] form:`, clean(await page.locator('main').innerText()).slice(0, 500));
  console.log(`[${tab}] inputs:`, JSON.stringify(await page.locator('main input:visible').evaluateAll(els => els.map(e => e.placeholder || e.getAttribute('aria-label') || e.name || e.type))));
  console.log(`[${tab}] buttons:`, JSON.stringify((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean)));
  await page.screenshot({ path: `screenshots/supplier-effects/search-${tab.toLowerCase()}-form.png` });
}
for (const tab of ['Activity', 'Transfer']) await start(tab);

// one real Activity search: Dubai, 30 days ahead, 2 participants -> which excursion suppliers / prices come back
await start('Activity');
await page.getByPlaceholder('Enter destination').click(); await page.keyboard.type('Dubai', { delay: 50 });
await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
const day = new Date(Date.now() + 30 * 864e5);
await page.getByPlaceholder('DD MMM YYYY').click();
await page.getByRole('button', { name: 'Next month' }).click().catch(() => {});
await page.getByRole('gridcell', { name: String(day.getDate()), exact: true }).first().click().catch(e => console.log('date pick:', e.message.slice(0, 80)));
await page.getByRole('button', { name: 'Search Activities' }).click();
await page.waitForTimeout(20000);
console.log('[Activity] results:', clean(await page.locator('main').innerText()).slice(0, 2500));
await page.screenshot({ path: 'screenshots/supplier-effects/search-activity-results.png', fullPage: true });

// contract rates (non-accommodation): the rates array of each contract
for (const id of [20, 21, 16, 14, 15, 11, 12]) {
  const c = await get(`/suppliers/services/contracts/${id}`);
  console.log(`rates ${id} ${c.contractName} basis=${c.rateBasis}:`, JSON.stringify((c.rates || []).map(r => ({ from: r.fromDate, to: r.toDate, product: r.productName ?? r.productId, option: r.optionName ?? r.option, pax: [r.paxFrom, r.paxTo], adult: r.adultRate ?? r.adult, child: r.childRate ?? r.child, infant: r.infantRate ?? r.infant, keys: Object.keys(r).join('|') }))).slice(0, 900));
}
console.log('\nsearch requests seen:', JSON.stringify(searches));
console.log('blocked:', JSON.stringify(log));
await browser.close();
