// Helper (not a test): READ-ONLY look at the last failing supplier checks on the 25 Nov build. Every save is blocked.
//  1. supplier list: codes on page 1 vs page 2, order after "Sort by Name"
//  2. empty Create on Add room / Add excursion: which messages show
//  3. supplier list Audit History: which filters the dialog offers
//  4. Contracts list Contract filter: does a QA contract of this run show (QA Auto Contract TNSRMN)
//   node scripts/probes/probe-supplier-leftovers.mjs
import { open } from '../lib/probe-lib.mjs';

const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const col = n => page.locator('main tbody tr:visible').evaluateAll((rows, n) => rows.map(r => (r.querySelector(`td:nth-child(${n})`)?.textContent || '').trim()), n);

// 1
await page.goto('/suppliers'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
const p1 = await col(1); console.log('1. page 1 codes:', JSON.stringify(p1), '| range:', clean(await page.getByText(/^\d+–\d+ of \d+$/).first().innerText()));
await page.getByRole('button', { name: /next page/i }).click(); await page.waitForTimeout(3500);
const p2 = await col(1); console.log('1. page 2 codes:', JSON.stringify(p2), '| range:', clean(await page.getByText(/^\d+–\d+ of \d+$/).first().innerText()));
console.log('1. repeated on page 2:', JSON.stringify(p2.filter(c => p1.includes(c))));
await page.getByRole('button', { name: /previous page/i }).click(); await page.waitForTimeout(3000);
const sortBtn = page.getByRole('button', { name: 'Sort by Name', exact: true }).first();
console.log('1. sort button html:', (await sortBtn.evaluate(e => e.outerHTML.slice(0, 300)).catch(e => 'none ' + e.message.slice(0, 40))));
for (const i of [1, 2]) {
  await page.keyboard.press('Escape');
  await sortBtn.click({ force: true }).catch(e => console.log('sort click:', e.message.slice(0, 60))); await page.waitForTimeout(3000);
  console.log(`1. after sort x${i} names:`, JSON.stringify(await col(2)), '| aria-sort:', JSON.stringify(await page.locator('main thead th').evaluateAll(t => t.map(e => e.getAttribute('aria-sort')))));
}

// 2
for (const [product, add] of [['Hotel', /^Add room$/i], ['Excursion', /^Add excursion$/i]]) {
  await page.goto('/suppliers/18/products'); await page.getByText('Choose a product type').waitFor({ timeout: 90000 });
  await page.getByRole('button', { name: product, exact: true }).last().click(); await page.waitForTimeout(2500);
  const addBtns = (await page.locator('main button:visible').allInnerTexts()).map(clean).filter(t => /^Add/i.test(t));
  console.log(`2. ${product} add buttons:`, JSON.stringify(addBtns));
  await page.locator('main button:visible').filter({ hasText: add }).first().click().catch(e => console.log('2. add click:', e.message.slice(0, 60)));
  await page.waitForTimeout(2000);
  console.log(`2. ${product} form buttons:`, JSON.stringify((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean).slice(-15)));
  await page.locator('main button:visible').filter({ hasText: /^Create( product)?$/i }).last().click().catch(e => console.log('2. create click:', e.message.slice(0, 60)));
  await page.waitForTimeout(2000);
  console.log(`2. ${product} messages:`, JSON.stringify((await page.locator('main .Mui-error:visible, main [class*=error]:visible, [role=alert]:visible').allInnerTexts()).map(clean).filter(Boolean)));
  await page.screenshot({ path: `screenshots/supplier-labels/empty-create-${product.toLowerCase()}.png` });
}

// 3
await page.goto('/suppliers'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
await page.locator('main button:visible').filter({ hasText: /^Audit history$/i }).click(); await page.waitForTimeout(3000);
console.log('3. audit dialog:', clean(await page.getByRole('dialog').last().innerText()).slice(0, 500));
await page.keyboard.press('Escape');

// 4
await page.goto('/contracts'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
const th = page.getByRole('columnheader', { name: /^Contract/ }).first();
await th.locator('span[aria-hidden=true]').first().click({ force: true }); await page.waitForTimeout(800);
for (const q of ['TNSRMN', 'QA-', 'MBH-2627']) {
  await page.locator('main thead').getByPlaceholder('Search contract').fill(q); await page.waitForTimeout(3000);
  console.log(`4. search "${q}":`, JSON.stringify((await page.locator('main tbody tr:visible').allInnerTexts()).map(clean).slice(0, 6)));
}
console.log('blocked (nothing saved):', JSON.stringify(log));
await browser.close();
