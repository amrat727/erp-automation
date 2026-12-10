// READ-ONLY probe (10 Dec 2026 validation, DMC): reservation > Itinerary > Product Search. Searches only - nothing is added
// or booked (every save is blocked; searches are read-only POSTs allowed by probe-lib).
//  KAN-217 activity card "per person" wording, KAN-221 transfer card buttons, KAN-225 currency switch on hotel results.
//   SHOTS=<folder> node scripts/probes/val10dec-product-search.mjs <reservationId> <yyyy-mm-dd from> <yyyy-mm-dd to>
import { open } from '../lib/probe-lib.mjs';

const [resId = '460', fromS = '2027-03-20', toS = '2027-03-23'] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || '.';
const log = [], searches = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
page.on('request', r => { if (/\/(hotel|activity|transfer)\/search/.test(r.url()) && r.method() === 'POST') searches.push(`${r.url().replace(/^.*\/pilot/, '')} ${(r.postData() || '').slice(0, 160)}`); });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const shot = n => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
const FROM = new Date(fromS + 'T12:00:00'), TO = new Date(toS + 'T12:00:00'), TODAY = new Date();
const monthsAhead = d => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
const pickDates = async (from, to) => {
  for (let i = 0; i < monthsAhead(from); i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(from.getDate()), exact: true }).first().click();
  if (to) { for (let i = 0; i < monthsAhead(to) - monthsAhead(from); i++) await page.getByRole('button', { name: 'Next month' }).click(); await page.getByRole('gridcell', { name: String(to.getDate()), exact: true }).first().click(); }
};
const panel = () => page.locator('main').locator('xpath=.//*[normalize-space(text())="Add product"]/ancestor::*[.//button[normalize-space(.)="Transfer"]][1]').first();
const openPanel = async tab => {
  await page.goto(`/reservations/${resId}`);
  await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 90000 }); await page.waitForTimeout(2500);
  await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(2500);
  await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click();
  await panel().waitFor({ timeout: 30000 });
  await panel().getByRole('button', { name: tab, exact: true }).first().click(); await page.waitForTimeout(1000);
};
const pickOneDate = async d => {
  const date = page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).first();
  await date.click(); await page.waitForTimeout(800);
  if (!(await page.getByRole('gridcell').first().isVisible().catch(() => false))) await date.locator('xpath=..').getByRole('button').first().click();
  await pickDates(d);
};
const only = (process.env.ONLY || '').split(',').filter(Boolean);
const run = async (k, fn) => { if (only.length && !only.includes(k)) return; console.log(`\n===== ${k}`); try { await fn(); } catch (e) { console.log(`${k} ERROR: ${String(e).split('\n')[0]}`); await shot(`${k}-error`).catch(() => {}); } };

await run('KAN-217', async () => {
  await openPanel('Activity');
  await page.getByPlaceholder('Enter destination').click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
  await pickOneDate(new Date(FROM.getTime() + 864e5));
  console.log('participants shown:', clean(await panel().innerText()).match(/\d+\s*(adult|participant|traveller|guest)s?[^,]*/i)?.[0] ?? '?');
  await page.getByRole('button', { name: 'Search Activities' }).click(); await page.waitForTimeout(12000);
  const t = clean(await page.locator('main').innerText());
  console.log('price phrases:', JSON.stringify([...t.matchAll(/From [A-Z]{3} [\d,.]+[^A-Z]{0,40}/g)].map(m => m[0]).slice(0, 8)));
  await shot('KAN-217-activity-cards');
});

await run('KAN-221', async () => {
  await openPanel('Transfer');
  await panel().getByRole('button', { name: 'Arrival', exact: true }).first().click({ timeout: 5000 }).catch(() => {});
  await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
  for (const [lbl, want] of [[/^Pickup/, /Airport \(DXB\)/], [/^Drop-off/, new RegExp(process.env.DROP || 'Dubai Marina')]]) {
    const f = page.getByLabel(lbl).filter({ visible: true }).first();
    await f.click(); await page.waitForTimeout(1200);
    await page.getByRole('option', { name: want }).first().click();
    console.log(lbl, '=', await f.inputValue());
  }
  await pickOneDate(FROM);
  await page.getByRole('button', { name: 'Search Transfers' }).click(); await page.waitForTimeout(12000);
  const cards = page.locator('main').getByRole('button', { name: /^(Book Now|Add to Itinerary|Details)$/ });
  console.log('buttons on transfer results:', JSON.stringify((await cards.allInnerTexts()).map(clean)));
  await shot('KAN-221-transfer-cards');
});

// KAN-225 on the stand-alone Product Search page: agent Sahil Chauhan (761) has AED + USD
await run('KAN-225b', async () => {
  await page.goto('/product-search');
  await page.getByRole('heading', { name: 'Select an agent to continue' }).waitFor({ timeout: 90000 });
  await page.locator('main').getByRole('combobox').first().click();
  await page.keyboard.type('Sahil Chauhan', { delay: 20 });
  await page.getByRole('option', { name: /Sahil Chauhan/ }).first().click({ timeout: 30000 });
  await page.getByRole('button', { name: 'Continue' }).last().click();
  await page.getByRole('button', { name: 'Hotel', exact: true }).click({ timeout: 60000 });
  await page.getByPlaceholder('Enter city').click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
  await page.getByPlaceholder('Check-in – Check-out').click();
  await pickDates(FROM, TO);
  await page.getByRole('button', { name: 'Search Hotels' }).click(); await page.waitForTimeout(15000);
  const price = () => page.locator('main').innerText().then(t => JSON.stringify([...clean(t).matchAll(/(AED|USD|\$)\s?[\d,]+\.\d\d/g)].map(m => m[0]).slice(0, 5)));
  console.log('prices before:', await price());
  await shot('KAN-225-before');
  const n0 = searches.length;
  // header chip "Sahil Chauhan AED v": click the AED part
  const chip = page.getByText('AED', { exact: true }).filter({ visible: true }).first();
  console.log('currency chip found:', await chip.count());
  await chip.click(); await page.waitForTimeout(1200);
  console.log('menu:', JSON.stringify((await page.locator('[role=option],[role=menuitem],[role=listbox] *').allInnerTexts()).map(clean).filter(Boolean).slice(0, 10)));
  await shot('KAN-225-menu');
  const usd = page.getByRole('option', { name: /USD/ }).or(page.getByRole('menuitem', { name: /USD/ })).first();
  await usd.click();
  await page.waitForTimeout(15000);
  console.log('new searches after switch:', searches.length - n0, JSON.stringify(searches.slice(n0)));
  console.log('prices after:', await price());
  await shot('KAN-225-after-usd');
});

await run('KAN-225', async () => {
  await openPanel('Hotel');
  await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
  await page.getByPlaceholder('Check-in – Check-out').filter({ visible: true }).last().click();
  await pickDates(FROM, TO);
  await page.getByRole('button', { name: 'Search Hotels' }).click(); await page.waitForTimeout(15000);
  const before = clean(await page.locator('main').innerText());
  console.log('prices before:', JSON.stringify([...before.matchAll(/(AED|USD|\$)\s?[\d,]+\.\d\d/g)].map(m => m[0]).slice(0, 6)));
  await shot('KAN-225-before');
  const n0 = searches.length;
  // the currency chip next to the agent
  const chip = page.locator('main').getByRole('button', { name: /^AED$/ }).first();
  console.log('currency chip found:', await chip.count());
  await chip.click(); await page.waitForTimeout(1200);
  console.log('currency options:', JSON.stringify((await page.getByRole('option').allInnerTexts().catch(() => [])).map(clean)), JSON.stringify((await page.getByRole('menuitem').allInnerTexts().catch(() => [])).map(clean)));
  await page.getByRole('option', { name: /USD/ }).first().click().catch(() => page.getByRole('menuitem', { name: /USD/ }).first().click());
  await page.waitForTimeout(15000);
  const after = clean(await page.locator('main').innerText());
  console.log('new searches after switch:', searches.length - n0, JSON.stringify(searches.slice(n0)));
  console.log('prices after:', JSON.stringify([...after.matchAll(/(AED|USD|\$)\s?[\d,]+\.\d\d/g)].map(m => m[0]).slice(0, 6)));
  await shot('KAN-225-after-usd');
});

console.log('\nsearches sent:', searches.length, '| blocked/sent writes:', log);
await browser.close();
