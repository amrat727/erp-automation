// Agents list like a user: widths, search (name/code/email/city), sort, Columns menu, status filters, Active switch on CODE (prompt? cancel / switch back).
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const CODE = process.env.CODE || 'AG-00832';
const { browser, page } = await session({ allowWrites: true });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = { saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 200)}`); });
const rows = async () => (await vis(page.locator('main tbody tr')).allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
const load = async () => { await page.goto('/agents'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2500); };
try {
  await page.setViewportSize({ width: 1500, height: 1100 }); if (!process.env.ONLYTAIL) {
  for (const [w, h] of [[1366, 768], [1920, 1080]]) { await page.setViewportSize({ width: w, height: h }); await load();
    out['overflow ' + w] = await page.evaluate(() => { const t = document.querySelector('main table'); const p = t?.parentElement; return t ? { table: t.scrollWidth, box: p.clientWidth, cut: [...document.querySelectorAll('main tbody td')].filter(td => td.scrollWidth > td.clientWidth + 1).map(td => td.innerText.trim()).slice(0, 8) } : null; });
    await shot(page, `p16-list-${w}`); }
  await page.setViewportSize({ width: 1500, height: 1100 }); await load();
  out.total = clean(await main().innerText()).match(/\d+–\d+ of \d+/)?.[0];
  const heads = await vis(page.locator('main thead th')).allInnerTexts(); out.headers = heads.map(clean);
  out.filterInputs = await vis(page.locator('main thead input')).evaluateAll(e => e.map(x => x.placeholder));
  for (const [ph, q] of [['Search name', 'blue lagoon'], ['Search code', '832'], ['Search email', 'bluelagoontravels'], ['Search name', 'BLUE  LAGOON'], ['Search name', 'Lagoon Blue']]) {
    const col = { 'Search name': 'Name', 'Search code': 'Code', 'Search email': 'Email' }[ph]; await vis(page.locator('main thead th').filter({ hasText: col })).first().hover(); await page.waitForTimeout(700); const inp = vis(page.getByPlaceholder(ph)).first(); if (!(await inp.count())) { out['no ' + ph] = true; continue; }
    await inp.fill(q); await page.waitForTimeout(3000); out[`search ${ph}=${q}`] = (await rows()).slice(0, 4); await inp.fill(''); await page.waitForTimeout(2000); }
  await page.locator('main thead th').filter({ hasText: 'Name' }).locator('.MuiTableSortLabel-root').first().dispatchEvent('click'); await page.waitForTimeout(3000); out.sortNameAsc = (await rows()).slice(0, 5).map(r => r.slice(0, 60));
  await page.locator('main thead th').filter({ hasText: 'Name' }).locator('.MuiTableSortLabel-root').first().dispatchEvent('click'); await page.waitForTimeout(3000); out.sortNameDesc = (await rows()).slice(0, 5).map(r => r.slice(0, 60));
  await load();
  }
  await load();
  await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(1500); out.columnsMenu = clean(await vis(page.locator('.MuiPopover-paper, [role=menu], [role=dialog]')).last().innerText()).slice(0, 600); await shot(page, 'p16-columns'); await page.keyboard.press('Escape');
  await vis(page.locator('main thead th').filter({ hasText: 'Status' })).first().hover(); await page.waitForTimeout(700); out.statusFilterPh = await vis(page.locator('main thead input')).evaluateAll(e => e.map(x => x.placeholder)); const stat = vis(page.locator('main thead th').filter({ hasText: 'Status' }).locator('[role=combobox]')).first(); if (await stat.count()) { await stat.click(); await page.waitForTimeout(1500); out.statusFilterOptions = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 10); await page.keyboard.press('Escape'); }
  // Active switch on our agent
  await vis(page.locator('main thead th').filter({ hasText: 'Code' })).first().hover(); await page.waitForTimeout(700); await vis(page.getByPlaceholder('Search code')).first().fill(CODE.replace('AG-', '')); await page.waitForTimeout(3000);
  const row = vis(page.locator('main tbody tr').filter({ hasText: CODE })).first(); const sw = row.locator('input[type=checkbox]').first();
  out.activeBefore = await sw.isChecked(); const n0 = out.saves.length; await sw.click({ force: true }); await page.waitForTimeout(2500);
  const dlg = vis(page.locator('[role=dialog]')).last(); out.deactivateDialog = (await dlg.count()) ? clean(await dlg.innerText()).slice(0, 700) : null; await shot(page, 'p16-deactivate');
  if (out.deactivateDialog) { await vis(dlg.getByRole('button', { name: /^(Cancel|No|Keep)/ })).last().click(); await page.waitForTimeout(1500); }
  out.deactivateCalls = out.saves.slice(n0);
  out.activeAfter = await sw.isChecked().catch(() => null);
  if (out.activeAfter === false) { await sw.click({ force: true }); await page.waitForTimeout(2500); const d2 = vis(page.locator('[role=dialog]')).last(); if (await d2.count()) { out.reactivateDialog = clean(await d2.innerText()).slice(0, 400); await vis(d2.getByRole('button', { name: /^(Yes|Activate|Confirm|OK)/ })).last().click(); await page.waitForTimeout(2000); } out.activeRestored = await sw.isChecked(); }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p16-error'); }
fs.writeFileSync('scratch/agt23/p16.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 8000));
await browser.close();
