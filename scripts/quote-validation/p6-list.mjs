// Quotes list checks: quick filters, column search, deactivate one row (DEACT=QT-000232), widths.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { DEACT } = process.env;
const { browser, page } = await session(); await page.setViewportSize({ width: 1500, height: 1000 });
const vis = l => l.filter({ visible: true });
const out = { saves: [], filters: {} };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 200)}`); });
const count = async () => clean(await vis(page.locator('.MuiTablePagination-displayedRows')).first().innerText().catch(() => '?'));
const firstRows = async (n = 6) => (await vis(page.locator('main tbody tr')).allInnerTexts()).slice(0, n).map(t => t.replace(/\s+/g, ' ').slice(0, 140));
const openSearch = async (i) => { const th = vis(page.locator('main thead th')).nth(i); const bb = await th.boundingBox(); await page.mouse.click(bb.x + 30, bb.y + bb.height / 2); await page.waitForTimeout(1200); };
try {
  await page.goto('/quotes'); await vis(page.getByRole('button', { name: 'Add Quote' })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  for (const f of (process.env.SKIPF ? [] : ['All', 'Quoted Today', 'Last 7 Days', 'Last 30 Days', 'Follow-up Due'])) { await vis(page.getByRole('button', { name: f, exact: true })).first().click(); await page.waitForTimeout(3500); out.filters[f] = { count: await count(), rows: await firstRows(4) }; }
  await vis(page.getByRole('button', { name: 'All', exact: true })).first().click(); await page.waitForTimeout(3000);
  await openSearch(0); await vis(page.getByPlaceholder('Search ref')).first().fill('230'); await page.waitForTimeout(3500); out.searchRef230 = { count: await count(), rows: await firstRows(3) };
  await vis(page.getByPlaceholder('Search ref')).first().fill(''); await page.waitForTimeout(2000); await page.keyboard.press('Escape');
  await openSearch(1); await vis(page.getByPlaceholder('Search name')).first().fill('sharma'); await page.waitForTimeout(3500); out.searchNameSharma = { count: await count(), rows: await firstRows(5) };
  await vis(page.getByPlaceholder('Search name')).first().fill(''); await page.waitForTimeout(2500); await page.keyboard.press('Escape');
  await shot(page, 'p6-list-1500');
  if (DEACT) {
    const row = vis(page.locator('main tbody tr')).filter({ hasText: DEACT }).first();
    await row.getByRole('switch').or(row.locator('input[type=checkbox]')).first().click(); await page.waitForTimeout(2500);
    const d = vis(page.locator('[role=dialog]')).last(); if (await d.count()) { out.deactDialog = clean(await d.innerText()).slice(0, 500); await shot(page, 'p6-deact-dialog'); await vis(d.getByRole('button', { name: /Deactivate|Yes|Confirm|OK/i })).last().click(); await page.waitForTimeout(3500); }
    out.deactToast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
    out.rowAfter = clean(await vis(page.locator('main tbody tr')).filter({ hasText: DEACT }).first().innerText().catch(() => 'row gone')).replace(/\n/g, ' ');
    out.allCountAfter = await count();
  }
  for (const w of [1366, 1920]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(2000); await shot(page, `p6-list-${w}`);
    out['cut' + w] = await vis(page.locator('main tbody tr td')).evaluateAll(tds => tds.filter(td => td.scrollWidth > td.clientWidth + 2 || [...td.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow === 'ellipsis')).map(td => td.innerText.trim().slice(0, 50)).slice(0, 12)); }
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'p6-list-error'); }
fs.writeFileSync('scratch/qt23/p6-list.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
