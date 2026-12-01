// Cleanup (QA data only): on "Testing season 3" (supplier 18), switch OFF every "QA Auto ..." contract, allotment and
// promotion whose Active switch is ON, for Hotel / Excursion / Private transfer. Rows that are OFF are never clicked.
//   node scripts/probes/cleanup-qa-supplier18.mjs [--dry]
import { open } from '../lib/probe-lib.mjs';

const DRY = process.argv.includes('--dry');
const { browser, page } = await open({ allow: DRY ? /\/search/ : /\/deactivate$|\/services\/contracts\/\d+$/ });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const done = [];
async function openTab(product, sub) {
  await page.goto('/suppliers/18/products');
  await page.getByText('Choose a product type').waitFor({ timeout: 90000 });
  await page.getByRole('button', { name: product, exact: true }).last().click();
  await page.getByRole('tab', { name: new RegExp('^' + sub + '$', 'i') }).last().click();
  await page.waitForTimeout(3500);
}
for (const product of ['Hotel', 'Excursion', 'Private transfer']) {
  for (const sub of ['Promotions', 'Allotment', 'Contract']) {
    try { await openTab(product, sub); } catch (e) { console.log(`${product}/${sub}: cannot open (${e.message.slice(0, 50)})`); continue; }
    for (let i = 0; i < 40; i++) {
      const rows = page.locator('main table:visible').last().locator('tbody tr:visible').filter({ hasText: /^QA Auto / });
      const on = rows.filter({ has: page.getByRole('switch', { checked: true }) });
      const n = await on.count();
      if (i === 0) console.log(`${product}/${sub}: ${await rows.count()} QA rows on this page, ${n} ON`);
      if (!n || DRY) break;
      const row = on.first();
      const label = clean(await row.locator('td').first().innerText()).slice(0, 60);
      if (!(await row.getByRole('switch').isChecked())) break;   // safety: never touch a switch that is OFF
      await row.getByRole('switch').click();
      const yes = page.getByRole('button', { name: /^Yes, Deactivate$/i }).last();
      await yes.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
      if (await yes.isVisible().catch(() => false)) await yes.click();
      const msg = await page.getByText(/ deactivated\.$/).first().waitFor({ timeout: 15000 }).then(() => 'deactivated').catch(() => 'NO MESSAGE');
      done.push(`${product}/${sub}: ${label} -> ${msg}`);
      console.log(`  ${label} -> ${msg}`);
      await openTab(product, sub);
    }
  }
}
console.log(`\n${done.length} switched off${DRY ? ' (dry run)' : ''}`);
await browser.close();
