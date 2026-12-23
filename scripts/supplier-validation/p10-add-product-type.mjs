// WRITE (our own supplier 602): Overview > Edit > tick product type TILE (default Private Transfer) > Save.
import { session, shot, clean, toast } from './lib.mjs';
const ID = process.env.ID || 602, TILE = process.env.TILE || 'Private Transfer';
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true }); const out = { TILE };
try {
  await page.goto(`/suppliers/${ID}/overview`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
  const t = page.locator(`[role=checkbox][aria-label="${TILE}"]`); out.before = await t.getAttribute('aria-checked'); if (out.before !== 'true') await t.click();
  await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); for (let i = 0; i < 15; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; }
  out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'p10-error'); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
