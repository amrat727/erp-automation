// WRITE (own supplier 603): Products > Hotel > Add Room, twice (Superior Room, Deluxe Creek View Room).
import { session, shot, clean, toast, rec } from './lib.mjs';
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1400 });
const out = [];
const ROOMS = [{ name: 'Superior Room', view: /City/, desc: 'Superior room of 22 sq m with a double or single bed, work desk, rain shower and Wi-Fi. Faces the Al Ras streets and the Spice Souk.', size: '237' },
               { name: 'Deluxe Creek View Room', view: /Creek|Sea|Water/, desc: 'Deluxe room of 28 sq m on the upper floors with a window over Dubai Creek and the abra stations, double or single bed, seating corner and Wi-Fi.', size: '301' }];
for (const R of ROOMS) { const o = { room: R.name }; api.length = 0;
  try {
    await page.goto('/suppliers/603/products'); await page.waitForTimeout(10000);
    await vis(page.getByRole('button', { name: 'Add Room' })).last().click(); await page.waitForTimeout(4000);
    await page.getByPlaceholder('Room Name').fill(R.name);
    const view = vis(main().locator('xpath=.//*[normalize-space(text())="View"]/following::input[1]')).first(); await view.click(); await page.waitForTimeout(1200);
    const opts = vis(page.getByRole('option')); o.viewOptions = (await opts.allInnerTexts()).slice(0, 15); const m = opts.filter({ hasText: R.view }); await (await m.count() ? m : opts).first().click(); await page.waitForTimeout(400);
    const size = vis(main().locator('xpath=.//*[normalize-space(text())="Size"]/following::input[1]')).first(); await size.fill(R.size).catch(() => {});
    const ed = vis(main().locator('[contenteditable=true]')).first(); if (await ed.count()) { await ed.click(); await page.keyboard.insertText(R.desc); }
    await shot(page, 's3-' + R.name.replace(/\W+/g, '-'));
    await vis(page.getByRole('button', { name: 'Create Product' })).last().click(); await page.waitForTimeout(5000); o.toast = await toast(page);
    const p = api.find(a => a.m === 'POST' && /products/.test(a.url)); o.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 160)}`);
    if (p && p.status < 300) { try { o.id = JSON.parse(p.res).id; } catch {} rec({ kind: 'room', id: o.id, supplier: 603, name: R.name }); }
  } catch (e) { o.error = String(e).slice(0, 300); await shot(page, 's3-error'); }
  out.push(o); console.log(JSON.stringify(o).slice(0, 900)); }
await browser.close();
