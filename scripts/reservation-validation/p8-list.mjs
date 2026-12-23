// Read-only: Reservations list quick filters, column search, widths; Add Traveller beyond the party; Group booking form.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1000 });
const vis = l => l.filter({ visible: true });
const out = { filters: {} };
const count = async () => clean(await vis(page.locator('.MuiTablePagination-displayedRows')).first().innerText().catch(() => '?'));
const rows = async (n = 5) => (await vis(page.locator('main tbody tr')).allInnerTexts()).slice(0, n).map(t => t.replace(/\s+/g, ' ').slice(0, 150));
try {
  await page.goto('/reservations'); await vis(page.getByRole('button', { name: 'Add Reservation' })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  for (const f of (process.env.SKIPF ? [] : ['All', 'Arriving Today', 'Arriving in 7 Days', 'Travelling Now', 'Closed', 'Storefront'])) { await vis(page.getByRole('button', { name: f, exact: true })).first().click(); await page.waitForTimeout(3500); out.filters[f] = { count: await count(), rows: await rows(4) }; }
  await vis(page.getByRole('button', { name: 'All', exact: true })).first().click(); await page.waitForTimeout(3000);
  const th = vis(page.locator('main thead th')).first(); const bb = await th.boundingBox(); await page.mouse.click(bb.x + 30, bb.y + bb.height / 2); await page.waitForTimeout(1200);
  const ph = await vis(page.locator('input[placeholder^="Search"]')).evaluateAll(e => e.map(x => x.placeholder)); out.searchFields = ph;
  const s = vis(page.locator('input[placeholder^="Search r"]')).first(); if (await s.count()) { for (const q of ['829', '000829', 'Mehra']) { await s.fill(q); await page.waitForTimeout(3500); out['searchRef ' + q] = { count: await count(), rows: await rows(2) }; } await s.fill(''); await page.keyboard.press('Escape'); await page.waitForTimeout(2000); }
  for (const w of [1366, 1500, 1920]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(2000); await shot(page, `p8-list-${w}`, false);
    out['cut' + w] = await vis(page.locator('main tbody tr')).first().evaluate(tr => [...tr.querySelectorAll('td')].filter(td => [td, ...td.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2)).map(td => td.innerText.trim().slice(0, 50))); }
  await page.setViewportSize({ width: 1500, height: 1400 });
  // 5th traveller on a 4-person booking
  await page.goto('/reservations/828'); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: /^Travellers/ })).first().click(); await page.waitForTimeout(3000);
  const add = vis(page.getByRole('button', { name: /Add Traveller/ })).first(); out.addTravellerDisabled = await add.isDisabled();
  if (!out.addTravellerDisabled) { await add.click(); await page.waitForTimeout(2000); out.fifthTravellerDialog = clean(await vis(page.locator('[role=dialog], .MuiDrawer-paper')).last().innerText()).slice(0, 400); await shot(page, 'p8-fifth-traveller'); await page.keyboard.press('Escape'); }
  // Group booking form
  await page.goto('/reservations/new'); await vis(page.getByPlaceholder('Arrival – Departure')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('button', { name: 'Group', exact: true })).first().click(); await page.waitForTimeout(1500);
  await vis(page.getByRole('button', { name: 'Room Wise' })).first().click().catch(() => {}); await page.waitForTimeout(1500);
  const t = clean(await vis(page.locator('main')).last().innerText()); out.groupForm = t.slice(t.indexOf('Configuration'), t.indexOf('Configuration') + 700);
  out.groupInputs = await vis(page.locator('main input')).evaluateAll(e => e.map(x => (x.placeholder || x.name || '') + '=' + x.value));
  await shot(page, 'p8-group-roomwise-form');
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'p8-error'); }
fs.writeFileSync('scratch/res23/p8-list.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
