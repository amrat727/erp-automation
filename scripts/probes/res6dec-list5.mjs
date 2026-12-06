// 6 Dec 2026 (READ-ONLY): header filters open on hover? Status/Type/Name + Active switch Cancel. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(15000);
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const safe = async (label, fn) => { try { await fn(); } catch (e) { console.log('!! ' + label + ': ' + e.message.split('\n').slice(0, 6).join(' / ')); } };
const list = async () => { await page.goto('/reservations'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000); };
const th = col => page.locator('main thead th').filter({ hasText: new RegExp('^' + col) }).first();
await list();
for (const col of ['Ref', 'Name', 'Status', 'Type', 'Active']) {
  await th(col).hover(); await page.waitForTimeout(700);
  console.log(col, JSON.stringify(await th(col).locator('input, [role=combobox]').evaluateAll(es => es.map(e => e.tagName + '|' + (e.getAttribute('placeholder') || '') + '|' + (e.getAttribute('role') || '') + '|vis=' + !!(e.offsetWidth || e.offsetHeight)))));
}
await safe('status', async () => {
  await th('Status').hover(); await page.waitForTimeout(500);
  await th('Status').locator('[role=combobox]').first().click(); await page.waitForTimeout(800);
  console.log('STATUS options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
  await page.getByRole('option', { name: 'Confirmed', exact: true }).click(); await page.waitForTimeout(4000); await page.keyboard.press('Escape');
  console.log('  statuses shown:', JSON.stringify([...new Set((await page.locator('main tbody tr:visible td:nth-child(3)').allInnerTexts()).map(clean))]), JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts()));
});
await list();
await safe('type', async () => { await th('Type').hover(); await page.waitForTimeout(500); await th('Type').locator('[role=combobox]').first().click(); await page.waitForTimeout(800);
  console.log('TYPE options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean))); await page.keyboard.press('Escape'); });
await list();
await safe('name', async () => { await th('Name').hover(); await page.getByPlaceholder('Search name').fill('zzzqqq'); await page.waitForTimeout(3500);
  console.log('zzzqqq range:', JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts()), '| tbody:', clean(await page.locator('main tbody').innerText()).slice(0, 100));
  await page.getByPlaceholder('Search name').fill('mansoori'); await page.waitForTimeout(3500); console.log('mansoori refs:', JSON.stringify(await page.locator('main tbody tr:visible td:first-child').allInnerTexts())); });
await list();
await safe('active', async () => {
  await th('Ref').hover(); await page.getByPlaceholder('Search ref').fill('000003'); await page.waitForTimeout(3500);
  const sw = page.locator('main tbody tr:visible').filter({ hasText: '000003' }).getByRole('switch');
  console.log('switch checked:', await sw.isChecked()); await sw.click(); await page.waitForTimeout(1500);
  const pop = page.locator('.swal2-popup:visible, [role=dialog]:visible').last();
  console.log('ACTIVE DIALOG:', clean(await pop.innerText()), JSON.stringify((await pop.locator('button').allInnerTexts()).map(clean)));
  await page.screenshot({ path: 'screenshots/res6dec/active-dialog.png' });
  await pop.getByRole('button', { name: /^Cancel$/i }).click(); await page.waitForTimeout(1500);
  console.log('after cancel checked:', await sw.isChecked());
});
await list();
await safe('amend', async () => { await page.locator('main').getByRole('button', { name: /^Amendment Requests/ }).first().click(); await page.waitForTimeout(4000); console.log('amend url:', page.url(), JSON.stringify(await page.getByRole('heading').allInnerTexts())); });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
