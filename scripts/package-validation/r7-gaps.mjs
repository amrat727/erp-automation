// 26 Dec gap checks, READ ONLY (writes blocked): (i) tooltips on every Package screen, list filters / sort / paging / columns,
// header-vs-value alignment at 1366 and 1920 px, Bundles list. Tooltip = span[aria-label] around the (i) svg (path "M11 7h2v2h-2z").
import { session, clean } from './lib.mjs';
import fs from 'fs';
const D = 'reports/Package-Validation/26dec/shots';
const shot = (p, n, full = true) => p.screenshot({ path: `${D}/${n}.png`, fullPage: full, timeout: 60000 }).catch(() => {});
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1100 });
const vis = l => l.filter({ visible: true });
const out = { tips: {} };
const panel = () => vis(page.locator('main')).last();
// every visible (i) with the label next to it, plus field labels that have no (i)
const tips = () => page.evaluate(() => {
  const m = [...document.querySelectorAll('main')].filter(x => x.offsetParent).pop() || document.body;
  const icons = [...m.querySelectorAll('span[aria-label]')].filter(s => s.offsetParent && s.querySelector('svg path[d^="M11 7h2v2h-2z"]'));
  const near = s => { let e = s.parentElement; for (let i = 0; i < 3 && e; i++, e = e.parentElement) { const t = e.innerText?.replace(/\s+/g, ' ').trim(); if (t) return t.slice(0, 50); } return ''; };
  const withTip = icons.map(s => ({ near: near(s), tip: s.getAttribute('aria-label') }));
  const labels = [...m.querySelectorAll('label, th, .MuiFormLabel-root')].filter(l => l.offsetParent && l.innerText.trim() && !l.querySelector('svg path[d^="M11 7h2v2h-2z"]') && !l.parentElement?.querySelector('svg path[d^="M11 7h2v2h-2z"]')).map(l => l.innerText.replace(/[\s*]+/g, ' ').trim()).filter(t => t.length < 40);
  return { withTip, noTip: [...new Set(labels)] };
});
// header label vs first-row value, text-node edges
const align = () => page.evaluate(() => {
  const t = [...document.querySelectorAll('main table')].filter(x => x.offsetParent).shift(); if (!t) return 'no table';
  const edge = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const rs = []; let nd; while ((nd = w.nextNode())) { if (!nd.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(nd); rs.push(...[...r.getClientRects()].filter(x => x.width > 0)); } return rs.length ? [Math.round(Math.min(...rs.map(x => x.left))), Math.round(Math.max(...rs.map(x => x.right)))] : null; };
  const hs = [...t.querySelectorAll('thead th')]; const rows = [...t.querySelectorAll('tbody tr')].slice(0, 5);
  return hs.map((h, i) => { const he = edge(h); const ce = rows.map(r => r.querySelectorAll('td')[i]).filter(Boolean).map(edge).filter(Boolean);
    const minL = ce.length ? Math.min(...ce.map(c => c[0])) : null; return { col: h.innerText.trim(), headLeft: he?.[0], valueLeft: minL, diff: he && minL !== null ? minL - he[0] : null, align: getComputedStyle(h).textAlign }; }).filter(x => x.col);
});
try {
  await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  out.tips.list = await tips();
  for (const w of [1366, 1920]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(2000); out['align' + w] = await align(); }
  await page.setViewportSize({ width: 1500, height: 1100 }); await page.waitForTimeout(1500);
  // columns menu
  await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(1200);
  out.columnsMenu = (await vis(page.locator('[role=menu], [role=presentation] .MuiPaper-root, [role=dialog]')).allInnerTexts()).map(clean).join(' | ').slice(0, 800); await shot(page, 'r7-columns', false); await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  // header controls (filter / sort icons)
  out.headerButtons = await page.evaluate(() => [...document.querySelectorAll('main thead th')].filter(h => h.offsetParent).map(h => h.innerText.trim() + ': ' + [...h.querySelectorAll('button, [role=button]')].map(b => b.getAttribute('aria-label') || b.title || b.innerText.trim() || 'icon').join(', ')));
  // name filter
  const nameH = vis(page.locator('main thead th')).first(); const nb = nameH.locator('button, [role=button]').last();
  if (await nb.count()) { await nb.click(); await page.waitForTimeout(1500); const inp = vis(page.locator('[role=dialog] input, .MuiPopover-root input, .MuiPopper-root input')).first();
    if (await inp.count()) { await inp.fill('Heritage'); await page.waitForTimeout(3000); out.nameFilterRows = (await vis(page.locator('main tbody tr')).allInnerTexts()).map(clean).slice(0, 10); out.nameFilterPaging = clean(await vis(page.locator('.MuiTablePagination-root')).first().innerText().catch(() => '')); await shot(page, 'r7-name-filter', false);
      await inp.fill(''); await page.waitForTimeout(2000); } await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
  // sort by Name header click
  const before = (await vis(page.locator('main tbody tr')).allInnerTexts()).map(t => clean(t).split('\n')[0]).slice(0, 5);
  await vis(page.locator('main thead th')).first().click({ position: { x: 20, y: 10 } }).catch(() => {}); await page.waitForTimeout(3000);
  const after = (await vis(page.locator('main tbody tr')).allInnerTexts()).map(t => clean(t).split('\n')[0]).slice(0, 5);
  out.sortByName = { before, after };
  // paging: next page, rows per page 25
  const next = vis(page.getByRole('button', { name: /next page/i })).first(); if (await next.count()) { await next.click(); await page.waitForTimeout(3000); out.page2 = clean(await vis(page.locator('.MuiTablePagination-root')).first().innerText().catch(() => '')); out.page2first = clean(await vis(page.locator('main tbody tr')).first().innerText()).split('\n')[0]; }
  const rpp = vis(page.locator('.MuiTablePagination-root [role=combobox], .MuiTablePagination-select')).first(); if (await rpp.count()) { await rpp.click(); await page.waitForTimeout(1000); out.rppOptions = (await vis(page.getByRole('option')).allInnerTexts()).map(clean); const o = vis(page.getByRole('option', { name: '25' })).first(); if (await o.count()) { await o.click(); await page.waitForTimeout(3000); out.rows25 = await vis(page.locator('main tbody tr')).count(); } else await page.keyboard.press('Escape'); }
  // Bundles tab
  await vis(page.getByRole('tab', { name: 'Bundles' })).first().click(); await page.waitForTimeout(3500);
  out.bundles = clean(await panel().innerText()).split('Bundles').slice(-1)[0].slice(0, 900); out.tips.bundles = await tips(); out.alignBundles = await align();
  // Add Package (manual) form steps
  await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2000);
  await vis(page.getByRole('button', { name: /^Add Package/ })).first().click(); await page.waitForTimeout(3000);
  out.addChoice = clean(await vis(page.locator('[role=dialog], main')).last().innerText()).slice(-800);
  const manual = vis(page.getByText(/^Manual/)).first(); if (await manual.count()) { await manual.click(); await page.waitForTimeout(3000); }
  const cont = vis(page.getByRole('button', { name: /^(Continue|Next|Start)/ })).first(); if (await cont.count()) { await cont.click(); await page.waitForTimeout(3000); }
  out.tips.addForm = await tips(); await shot(page, 'r7-add-form');
  // detail tabs of 104 and 105
  for (const [id, tabs] of [['104', ['Overview', 'Products', 'Policies']], ['105', ['Overview', 'Products', 'Upgrades', 'Alternates', 'Policies']]]) {
    await page.goto('/packages/' + id); await page.waitForTimeout(9000);
    for (const tname of tabs) { const t = vis(page.getByRole('tab', { name: new RegExp('^' + tname) })).first(); if (!(await t.count())) { out.tips[`${id}-${tname}`] = 'no tab'; continue; } await t.click(); await page.waitForTimeout(3000); out.tips[`${id}-${tname}`] = await tips(); }
    const ed = vis(panel().getByRole('button', { name: 'Edit', exact: true })).first(); await vis(page.getByRole('tab', { name: /^Overview/ })).first().click(); await page.waitForTimeout(2000);
    if (id === '104' && await ed.count()) { await ed.click(); await page.waitForTimeout(3000); out.tips['104-edit'] = await tips(); await shot(page, 'r7-104-edit'); await page.keyboard.press('Escape'); }
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'r7-error'); }
fs.writeFileSync('scratch/pkg26/r7.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 30000));
await browser.close();
