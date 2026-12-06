// 6 Dec 2026 (READ-ONLY): Reservation list header filters (Status/Type/Name) + Add Reservation form validation/options. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(15000);
await page.setViewportSize({ width: 1500, height: 950 });
const S = 'screenshots/res6dec/';
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const safe = async (label, fn) => { try { await fn(); } catch (e) { console.log('!! ' + label + ': ' + e.message.split('\n')[0]); } };
const list = async () => { await page.goto('/reservations'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000); };
await list();
for (const col of ['Name', 'Status', 'Type']) {
  await safe(col, async () => {
    const th = page.locator('main thead th').filter({ hasText: new RegExp('^' + col) }).first();
    await th.hover(); await page.waitForTimeout(500);
    await th.locator('span[role=button]').filter({ hasText: col }).first().click(); await page.waitForTimeout(1200);
    await page.screenshot({ path: S + 'hdr-' + col + '.png' });
    console.log(col, 'inputs in th:', JSON.stringify(await th.locator('input, [role=combobox]').evaluateAll(es => es.map(e => e.tagName + '|' + (e.getAttribute('placeholder') || '') + '|' + (e.getAttribute('role') || '') + '|vis=' + !!e.offsetParent))));
    const combo = th.locator('[role=combobox]').first();
    if (await combo.count()) { await combo.click(); await page.waitForTimeout(800); console.log('  options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
      if (col === 'Status') { await page.getByRole('option', { name: 'Confirmed', exact: true }).click(); await page.waitForTimeout(4000);
        console.log('  statuses shown:', JSON.stringify([...new Set((await page.locator('main tbody tr:visible td:nth-child(3)').allInnerTexts()).map(clean))]), JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts())); }
      await page.keyboard.press('Escape'); }
    if (col === 'Name') { await page.getByPlaceholder('Search name').fill('zzzqqq'); await page.waitForTimeout(3500); console.log('  zzzqqq range:', JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts()), 'empty text:', clean(await page.locator('main tbody').innerText()).slice(0, 120));
      await page.getByPlaceholder('Search name').fill('mansoori'); await page.waitForTimeout(3500); console.log('  mansoori refs:', JSON.stringify(await page.locator('main tbody tr:visible td:first-child').allInnerTexts())); }
  });
  await list();
}
// Active switch dialog (Cancel only)
await safe('active', async () => {
  const th = page.locator('main thead th').filter({ hasText: /^Ref/ }).first(); await th.hover(); await th.locator('span[role=button]').filter({ hasText: 'Ref' }).first().click();
  await page.getByPlaceholder('Search ref').fill('000003'); await page.waitForTimeout(3500);
  const sw = page.locator('main tbody tr:visible').filter({ hasText: '000003' }).getByRole('switch');
  console.log('switch checked:', await sw.isChecked()); await sw.click(); await page.waitForTimeout(1500);
  const pop = page.locator('.swal2-popup:visible, [role=dialog]:visible').last();
  console.log('ACTIVE DIALOG:', clean(await pop.innerText()), JSON.stringify((await pop.locator('button').allInnerTexts()).map(clean)));
  await page.screenshot({ path: S + 'active-dialog.png' });
  await pop.getByRole('button', { name: /^Cancel$/i }).click(); await page.waitForTimeout(1500);
  console.log('after cancel checked:', await sw.isChecked());
});
// TC-RES-01 menu
await safe('menu', async () => { await page.goto('/dashboard'); await page.locator('nav, aside').first().getByRole('button', { name: 'Reservation', exact: true }).click({ timeout: 60000 }); await page.waitForTimeout(3000); console.log('menu url:', page.url()); });
await safe('amend', async () => { await list(); await page.getByRole('button', { name: /^Amendment Requests/ }).click(); await page.waitForTimeout(4000); console.log('amend url:', page.url(), JSON.stringify(await page.getByRole('heading').allInnerTexts())); });
// FORM
await page.goto('/reservations/new'); await page.waitForTimeout(8000);
const main = page.locator('main');
await safe('empty save', async () => {
  await main.getByRole('button', { name: 'Save', exact: true }).last().click(); await page.waitForTimeout(2000);
  const errs = await page.locator('.Mui-error:visible, .MuiFormHelperText-root:visible, [role=alert]:visible').allInnerTexts();
  console.log('EMPTY SAVE messages:', JSON.stringify([...new Set(errs.map(clean).filter(Boolean))]));
  await page.screenshot({ path: S + 'form-empty-save.png', fullPage: true });
});
for (const name of ['Branch', 'Department', 'Exchange Type']) await safe(name, async () => {
  await main.getByRole('combobox', { name, exact: true }).last().click(); await page.waitForTimeout(1200);
  console.log('FORM ' + name + ':', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean))); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
});
await safe('agent', async () => { await main.getByRole('combobox', { name: 'Agent', exact: true }).last().click(); await page.keyboard.type('QA Auto Agent', { delay: 30 }); await page.waitForTimeout(3000);
  console.log('AGENT QA options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean).slice(0, 15))); await page.keyboard.press('Escape'); });
await safe('cancel', async () => { await main.getByRole('button', { name: 'Cancel', exact: true }).last().click(); await page.waitForTimeout(3000); console.log('after Cancel url:', page.url()); });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
