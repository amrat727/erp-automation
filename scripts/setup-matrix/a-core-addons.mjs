// WRITE (DMC Core > Addons, realistic): add the hotel add-ons the matrix needs, through the Add Addon dialog.
import { session, shot, clean, toast, rec } from './lib.mjs';
const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1200 });
const NAMES = ['Dhow Creek Dinner Cruise', 'Early Check-in (from 08:00)', 'Airport Transfer (Private Sedan)'];
for (const n of NAMES) { const o = { n }; api.length = 0;
  try {
    await page.goto('/addons'); await page.waitForTimeout(8000);
    if (await vis(page.locator('main').last().getByText(n, { exact: true })).count()) { o.skip = 'exists'; console.log(JSON.stringify(o)); continue; }
    await vis(page.getByRole('button', { name: 'Add Addon' })).last().click(); await page.waitForTimeout(2500);
    const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
    await d.getByPlaceholder('Enter name').fill(n);
    await d.getByPlaceholder('Select product').click(); await page.waitForTimeout(1000); await vis(page.getByRole('option')).filter({ hasText: /^Accommodation$/ }).first().click();
    await d.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(4000);
    o.toast = await toast(page); o.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 160)}`);
    const p = api.find(a => a.m === 'POST' && /addons/.test(a.url) && a.status < 300); if (p) { try { const j = JSON.parse(p.res); o.id = j.id ?? j; } catch {} rec({ kind: 'core-addon', id: o.id, name: n }); }
  } catch (e) { o.error = String(e).slice(0, 300); await shot(page, 'A-core-addon-error'); }
  console.log(JSON.stringify(o)); }
await browser.close();
