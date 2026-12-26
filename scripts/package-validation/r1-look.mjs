// 26 Dec retest, READ ONLY (writes blocked): package list widths + alignment (KAN-301), transfer upgrade options of 105 (KAN-402),
// package Audit History (KAN-273, KAN-401), reservation 830 itinerary grid at 1500 px (KAN-403).
import { session, clean } from './lib.mjs';
import fs from 'fs';
const D = 'reports/Package-Validation/26dec/shots';
const shot = (p, n, full = true) => p.screenshot({ path: `${D}/${n}.png`, fullPage: full, timeout: 60000 }).catch(() => {});
const { browser, page, log } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1100 });
const vis = l => l.filter({ visible: true });
const out = {};
const mainText = async () => clean(await vis(page.locator('main')).last().innerText());
// header vs first-cell left/right edges per column
const align = () => page.evaluate(() => {
  const t = [...document.querySelectorAll('main table')].find(x => x.offsetParent); if (!t) return 'no table';
  const hs = [...t.querySelectorAll('thead th')]; const r = t.querySelector('tbody tr'); if (!r) return 'no rows';
  const cs = [...r.querySelectorAll('td')];
  const edge = el => { const rg = document.createRange(); rg.selectNodeContents(el); const rs = [...rg.getClientRects()].filter(x => x.width > 0); return rs.length ? [Math.round(Math.min(...rs.map(x => x.left))), Math.round(Math.max(...rs.map(x => x.right)))] : null; };
  return hs.map((h, i) => { const lab = [...h.querySelectorAll('*')].find(e => e.children.length === 0 && e.innerText?.trim()) || h; const c = cs[i]; if (!c) return null;
    const leaf = [...c.querySelectorAll('*')].filter(e => e.children.length === 0 && e.innerText?.trim())[0] || c;
    const he = edge(lab), ce = edge(leaf); return { col: h.innerText.trim(), head: he, cell: ce, cellText: c.innerText.trim().slice(0, 30), dLeft: he && ce ? ce[0] - he[0] : null, dRight: he && ce ? ce[1] - he[1] : null, textAlign: getComputedStyle(c).textAlign }; }).filter(Boolean);
});
try {
  // 1. package list
  await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  out.listTop = (await mainText()).slice(0, 1500);
  for (const w of [1366, 1920]) {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(2500); await shot(page, `r1-list-${w}`, false);
    out['cut' + w] = await vis(page.locator('main tbody tr')).evaluateAll(trs => trs.slice(0, 15).flatMap(tr => [...tr.querySelectorAll('td')].filter(td => [td, ...td.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2)).map(td => td.innerText.trim().slice(0, 70))));
    out['align' + w] = await align();
  }
  await page.setViewportSize({ width: 1500, height: 1100 });
  out.listButtons = (await vis(page.locator('main button')).allInnerTexts()).map(clean).filter(Boolean).slice(0, 40);
  out.paging = clean(await vis(page.locator('.MuiTablePagination-root, [class*=pagination]')).first().innerText().catch(() => ''));
  // 2. audit history from the list
  const ah = vis(page.getByRole('button', { name: 'Audit History' })).first();
  if (await ah.count()) { await ah.click(); await page.waitForTimeout(6000); const dlg = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
    out.audit = clean(await dlg.innerText()).slice(0, 6000); await shot(page, 'r1-audit'); await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
  else out.audit = 'no Audit History button on list';
  // 3. 105 upgrades: transfer upgrade options (do not save)
  await page.goto('/packages/105/upgrades'); await page.waitForTimeout(9000);
  out.upgrades105 = (await mainText()).slice(0, 2500); await shot(page, 'r1-105-upgrades');
  const tr = vis(page.locator('main')).last().getByText('Upgrade services').first().locator('xpath=following::input[1]');
  if (await tr.count()) { await tr.click(); await page.waitForTimeout(2500); out.transferUpgradeOptions = (await vis(page.getByRole('option')).allInnerTexts()).map(clean); await shot(page, 'r1-105-transfer-options', false); await page.keyboard.press('Escape'); }
  // detail-page audit history of 105, if the detail has one
  await page.goto('/packages/105'); await page.waitForTimeout(9000);
  out.detail105Buttons = (await vis(page.locator('main').last().getByRole('button')).allInnerTexts()).map(clean).filter(Boolean).slice(0, 30);
  const ah2 = vis(page.getByRole('button', { name: /Audit History|History/ })).first();
  if (await ah2.count()) { await ah2.click(); await page.waitForTimeout(6000); out.audit105 = clean(await vis(page.locator('[role=dialog], .MuiDrawer-paper')).last().innerText()).slice(0, 6000); await shot(page, 'r1-105-audit'); await page.keyboard.press('Escape'); }
  // 4. reservation 830 itinerary grid at 1500
  await page.goto('/reservations/830'); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
  out.itin830 = await page.evaluate(() => { const t = [...document.querySelectorAll('main table')].find(x => x.offsetParent && /Product|Meal/i.test(x.innerText)); if (!t) return 'no table';
    const hs = [...t.querySelectorAll('thead th')].map(h => ({ col: h.innerText.trim(), w: Math.round(h.getBoundingClientRect().width) }));
    const rows = [...t.querySelectorAll('tbody tr')].slice(0, 6).map(r => [...r.querySelectorAll('td')].map(td => ({ txt: td.innerText.trim().slice(0, 40), cut: [td, ...td.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2) })));
    return { hs, rows }; });
  await shot(page, 'r1-830-itinerary', false);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'r1-error'); }
out.blocked = log.filter(l => /BLOCKED/.test(l));
fs.writeFileSync('scratch/pkg26/r1.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 20000));
await browser.close();
