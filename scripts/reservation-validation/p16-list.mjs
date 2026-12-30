// 30 Dec READ-ONLY checks on the v1.0.2 Reservations list: Amendments page, Columns menu, row share, header search,
// quick filters (cancelled in operational filters? old KAN-391), sorting, paging, widths/alignment at 1366 + 1920 (old KAN-397).
// Nothing is saved: writes blocked by session({allowWrites:false}); share popover only read then Escape.
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, tip, log } = await start(1500, 1000);
const SKIP = process.env.SKIP || '';
const out = {}; const save = () => fs.writeFileSync('scratch/res29/' + (process.env.OUT || 'p16-list') + '.json', JSON.stringify(out, null, 1));
const step = async (k, fn) => { if (SKIP.includes(k)) return; try { await fn(); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0].slice(0, 300); await sh('list-err-' + k, false); await page.keyboard.press('Escape').catch(() => {}); } save(); };
const away = () => page.mouse.move(3, 990);
// the list REMEMBERS header filters across page loads (and workspace tabs sync between logins), so clear them every time
const clearFilters = async () => { const ca = vis(page.getByRole('button', { name: 'Clear All Filters' })).first(); if (await ca.count()) { await ca.click().catch(() => {}); await page.waitForTimeout(3000); } for (let k = 0; k < 6; k++) { const c = vis(page.locator('main button[aria-label^="Clear "][aria-label$=" filter"]')); if (!(await c.count())) break; await c.first().click().catch(() => {}); await page.waitForTimeout(2500); } };
const goList = async () => { await page.goto('/reservations'); await vis(page.getByRole('button', { name: /Add Reservation/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(4000); await clearFilters(); };
const pager = async () => clean(await vis(page.locator('main')).last().evaluate(m => { const t = m.innerText; const a = t.match(/\d+–\d+ of \d+/); const b = t.match(/Page \d+ of \d+/); return `${a ? a[0] : '?'} | ${b ? b[0] : '?'}`; }));
const headers = () => vis(page.locator('main thead th')).evaluateAll(e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
const grid = async () => { const h = await headers(); return vis(page.locator('main tbody tr')).evaluateAll((trs, h) => trs.map(tr => { const o = {}; [...tr.querySelectorAll('td')].forEach((td, i) => o[h[i] || 'c' + i] = td.innerText.replace(/\s+/g, ' ').trim()); o._store = !!tr.querySelector('td:first-child svg'); return o; }), h); };
const waitRows = async () => { await page.waitForTimeout(2500); for (let i = 0; i < 20; i++) { if (!(await vis(page.locator('main .MuiSkeleton-root')).count())) break; await page.waitForTimeout(1000); } };
const showAll = async () => { await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(1200); const sa = vis(page.getByRole('button', { name: 'Show All' })).first(); if (await sa.count() && await sa.isEnabled()) await sa.click(); await page.waitForTimeout(1200); await page.keyboard.press('Escape'); await page.waitForTimeout(1000); return clean(await vis(page.getByRole('button', { name: /^Columns/ })).first().innerText()); };
const rpp = async n => { const s = vis(page.locator('main').getByText('Rows per page:').locator('xpath=following::*[@role="combobox" or @aria-haspopup="listbox"][1]')).first(); if (!(await s.count())) return 'no rows-per-page select'; await s.click({ timeout: 15000 }); await page.waitForTimeout(1000); const opts = await vis(page.getByRole('option')).allInnerTexts(); const o = vis(page.getByRole('option', { name: String(n), exact: true })).first(); if (await o.count()) await o.click(); else await page.keyboard.press('Escape'); await waitRows(); return opts; };
const searchIn = async (col, q) => { const th = vis(page.locator('main thead th')).filter({ hasText: new RegExp('^' + col) }).first(); let inp = th.locator('input'); if (!(await inp.isVisible().catch(() => false))) { const bb = await th.boundingBox(); await page.mouse.click(bb.x + 15, bb.y + bb.height / 2); await page.waitForTimeout(1000); }
  inp = th.locator('input'); await inp.fill(q); await waitRows(); await page.waitForTimeout(1500); const g = await grid(); const r = { placeholder: await inp.getAttribute('placeholder'), pager: await pager(), rows: g.slice(0, 5).map(o => Object.values(o).join(' | ').slice(0, 170)) }; await inp.fill('').catch(() => {}); await clearFilters(); await waitRows(); return r; };

await goList();
await step('amendments', async () => {
  const b = vis(page.getByRole('button', { name: /Amendment/ })).first(); out.amendBtn = { text: clean(await b.innerText()), aria: await b.getAttribute('aria-label') };
  await b.click(); await page.waitForTimeout(3000); await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {}); await waitRows(); await page.waitForTimeout(8000);
  const m = vis(page.locator('main')).last(); out.amend = { url: page.url(), text: clean(await m.innerText()).slice(0, 3000) };
  const sel = vis(m.locator('[role=combobox], [aria-haspopup=listbox]')).first(); if (await sel.count()) { await sel.click(); await page.waitForTimeout(1000); out.amend.filterOptions = await vis(page.getByRole('option')).allInnerTexts(); await page.keyboard.press('Escape'); await page.waitForTimeout(600); }
  const i = vis(m.locator('span[aria-label]:has(svg)')).first(); if (await i.count()) { await i.hover(); await page.waitForTimeout(900); out.amend.infoTip = await tip(); await away(); }
  await sh('list-amendments-page', false);
  await goList();
});
await step('columns', async () => {
  out.columnsBefore = await headers();
  await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(1200);
  const items = vis(page.locator('[role=menu] li[role=menuitem]')); out.columnHidden = [];
  for (let i = 0; i < await items.count(); i++) { const li = items.nth(i); if (!(await li.locator('input').isChecked())) out.columnHidden.push(clean(await li.innerText())); }
  // show Departure only, then all
  await items.filter({ hasText: 'Departure' }).first().click(); await page.waitForTimeout(1200); out.afterDeparture = { btn: clean(await vis(page.getByRole('button', { name: /^Columns/ })).first().innerText()), headers: await headers() };
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  out.afterShowAll = await showAll(); out.headersAll = await headers();
  await sh('list-all-columns', false);
});
await step('storefrontIcon', async () => {
  const icon = vis(page.locator('main tbody tr td:first-child svg')).first();
  if (await icon.count()) { await icon.hover(); await page.waitForTimeout(900); out.storefrontIconTip = await tip(); out.storefrontRow = clean(await icon.locator('xpath=ancestor::tr').innerText()).replace(/\n/g, ' | '); await away(); }
  const prod = vis(page.locator('main tbody tr td:nth-child(4) span')).filter({ hasText: /Hotel|Activity|Transfer|products/ }).first();
  if (await prod.count()) { await prod.hover(); await page.waitForTimeout(1000); out.productsHoverTip = (await tip()).slice(0, 400); await sh('list-products-hover', false); await away(); }
});
await step('search', async () => {
  out.search = {};
  for (const [c, q] of [['Ref', '894'], ['Ref', '000894'], ['Ref', 'AGH-DESAI-0312'], ['Name', 'Desai'], ['Name', 'AGH-DESAI-0312'], ['Name', 'Rohan'], ['Agent', 'Arabian Gulf']]) {
    try { out.search[`${c}:${q}`] = await searchIn(c, q); } catch (e) { out.search[`${c}:${q}`] = 'ERR ' + String(e).split('\n')[0].slice(0, 150); } save(); }
  out.searchPlaceholders = await page.locator('main thead th input').evaluateAll(e => e.map(x => x.placeholder));
});
await step('globalSearch', async () => {
  out.global = {};
  for (const q of ['AGH-DESAI-0312', '000894', 'Desai']) {
    await page.keyboard.press('Control+k'); await page.waitForTimeout(1500);
    const inp = vis(page.locator('[role=dialog] input, .MuiPopover-paper input, .MuiModal-root input')).first();
    if (!(await inp.count())) { out.global[q] = 'no search box opened by Ctrl+K'; await page.keyboard.press('Escape'); continue; }
    await inp.fill(q); await page.waitForTimeout(5000); out.global[q] = clean(await vis(page.locator('[role=dialog], .MuiModal-root')).last().innerText()).slice(0, 800);
    await sh('list-global-' + q.replace(/\W/g, ''), false); await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  }
});
await step('rowShare', async () => {
  const th = vis(page.locator('main thead th')).filter({ hasText: /^Ref/ }).first(); const bb = await th.boundingBox(); await page.mouse.click(bb.x + 15, bb.y + bb.height / 2); await page.waitForTimeout(800);
  await th.locator('input').fill('000894'); await waitRows(); await page.waitForTimeout(1500);
  const row = vis(page.locator('main tbody tr')).filter({ hasText: '000894' }).first(); out.row894 = clean(await row.innerText()).replace(/\n/g, ' | ');
  const btn = row.locator('button[title=Share]'); await btn.hover(); await page.waitForTimeout(900); out.rowShareTip = await tip();
  const url0 = page.url(); await btn.click(); await page.waitForTimeout(2000); out.urlAfterShareClick = page.url(); out.shareOpenedBooking = page.url() !== url0;
  const d = vis(page.locator('[role=dialog], [role=menu], .MuiPopover-paper, .MuiPopper-root')).last();
  out.rowShare = clean(await d.innerText().catch(() => '')).slice(0, 1200);
  out.rowShareControls = await d.locator('button, input, [role=menuitem], a').evaluateAll(e => e.map(x => (x.innerText || x.value || x.getAttribute('aria-label') || x.placeholder || '').replace(/\s+/g, ' ').trim() + (x.disabled ? ' [disabled]' : ''))).catch(() => []);
  await sh('list-row-share', false); await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  if (page.url() !== url0) await goList();
});
await step('filters', async () => {
  await goList(); out.showAll2 = await showAll(); out.rppOptions = await rpp(100);
  out.filters = {};
  for (const f of ['All', 'Arriving Today', 'Arriving in 7 Days', 'Travelling Now', 'Closed', 'Storefront']) {
    const b = vis(page.getByRole('button', { name: f, exact: true })).first(); await b.hover(); await page.waitForTimeout(800); const t = await tip(); await b.click(); await waitRows(); await page.waitForTimeout(2000);
    const F = { tip: t, pager: await pager(), rows: [] };
    if (f !== 'All') { for (let p = 0; p < 5; p++) { F.rows.push(...(await grid())); const nx = vis(page.getByRole('button', { name: 'Go to next page' })).first(); if (!(await nx.count()) || await nx.isDisabled()) break; await nx.click(); await waitRows(); } }
    F.statusCount = F.rows.reduce((a, r) => (a[r.Status] = (a[r.Status] || 0) + 1, a), {});
    F.cancelled = F.rows.filter(r => /Cancel/i.test(r.Status)).map(r => `${r.Ref} ${r.Status} ${r.Arrival}-${r.Departure}`);
    F.sample = F.rows.slice(0, 12).map(r => `${r.Ref}|${r.Status}|${r.Arrival}|${r.Departure}|${r.Type}|${r._store ? 'storefront-icon' : ''}`);
    F.datesOut = F.rows.map(r => `${r.Ref}|${r.Status}|${r.Arrival}|${r.Departure}`);
    out.filters[f] = F; await sh('list-filter-' + f.replace(/\W/g, ''), false); save();
    // back to page 1
    const b2 = vis(page.getByRole('button', { name: 'All', exact: true })).first(); if (f !== 'All') { await b2.click(); await waitRows(); }
  }
});
await step('sorting', async () => {
  await goList(); await showAll(); out.sort = {};
  const parse = (h, v) => /Arrival|Departure/.test(h) ? Date.parse(v) || 0 : v;
  for (const c of ['Ref', 'Name', 'Status', 'Arrival', 'Agent', 'Departure', 'Products', 'Type', 'Currency']) {
    const b = vis(page.getByRole('button', { name: `Sort by ${c}`, exact: true })).first(); if (!(await b.count())) { out.sort[c] = 'no sort button'; continue; }
    const S = {};
    for (const dir of ['first', 'second']) { await b.click(); await waitRows(); await page.waitForTimeout(1500); const g = await grid(); S[dir] = g.slice(0, 6).map(r => r[c]); const vals = g.map(r => parse(c, r[c])); const asc = vals.every((v, i) => i === 0 || (typeof v === 'number' ? vals[i - 1] <= v : String(vals[i - 1]).localeCompare(String(v), undefined, { numeric: true, sensitivity: 'base' }) <= 0)); const desc = vals.every((v, i) => i === 0 || (typeof v === 'number' ? vals[i - 1] >= v : String(vals[i - 1]).localeCompare(String(v), undefined, { numeric: true, sensitivity: 'base' }) >= 0)); S[dir + 'Order'] = asc ? 'asc' : desc ? 'desc' : 'NOT SORTED'; await b.hover(); await page.waitForTimeout(700); S[dir + 'Tip'] = await tip(); await away(); }
    out.sort[c] = S; save();
  }
});
await step('paging', async () => {
  await goList(); out.paging = { start: await pager(), rppOptions: await rpp(10) };
  const nx = vis(page.getByRole('button', { name: 'Go to next page' })).first(); const pv = vis(page.getByRole('button', { name: 'Go to previous page' })).first();
  out.paging.prevDisabledOnFirst = await pv.isDisabled(); const r1 = (await grid()).map(r => r.Ref);
  await nx.click(); await waitRows(); out.paging.page2 = await pager(); const r2 = (await grid()).map(r => r.Ref); out.paging.overlap = r1.filter(x => r2.includes(x));
  out.paging.page2first = r2.slice(0, 3); out.paging.hasPageJump = await vis(page.locator('main input[type=number], main [aria-label*="page" i] input')).count();
  out.paging.lastPageButton = await vis(page.getByRole('button', { name: /last page|first page/i })).count();
  await rpp(25); out.paging.after25 = await pager();
});
await step('widths', async () => {
  for (const cols of ['default', 'all']) for (const w of [1366, 1920]) {
    await goList(); if (cols === 'all') await showAll(); await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(2500);
    const m = await page.evaluate(() => {
      const ths = [...document.querySelectorAll('main thead th')].filter(t => t.getBoundingClientRect().width > 0);
      const trs = [...document.querySelectorAll('main tbody tr')].filter(t => t.getBoundingClientRect().width > 0).slice(0, 10);
      const firstText = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() && n.parentElement.getBoundingClientRect().width > 0 ? 1 : 3 }); const n = w.nextNode(); if (!n) return null; const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right) }; };
      const firstBox = el => { const c = [...el.querySelectorAll('*')].find(x => { const b = x.getBoundingClientRect(); return b.width > 0 && (x.tagName === 'svg' || x.children.length === 0); }); return c ? Math.round(c.getBoundingClientRect().left) : null; };
      const scroller = document.querySelector('main table')?.closest('[class*=TableContainer], [style*=overflow]') || document.querySelector('main table')?.parentElement;
      const cols = ths.map((th, i) => { const lab = th.querySelector('[role=button]') || th; const lt = firstText(lab); const thR = th.getBoundingClientRect();
        const cells = trs.map(tr => tr.children[i]).filter(Boolean);
        const starts = cells.map(td => { const t = firstText(td); const b = firstBox(td); return Math.min(t ? t.l : 1e9, b ?? 1e9); }).filter(v => v < 1e9);
        const ends = cells.map(td => { const t = [...td.querySelectorAll('*')].concat(td).filter(e => e.children.length === 0 && e.textContent.trim()); return t.length ? Math.round(Math.max(...t.map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right; }))) : null; }).filter(v => v != null);
        const cut = cells.filter(td => [td, ...td.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible')).map(td => ({ text: td.innerText.trim().slice(0, 60), title: td.querySelector('[title]')?.title || td.title || '' }));
        return { col: th.innerText.replace(/\s+/g, ' ').trim(), thLeft: Math.round(thR.left), thRight: Math.round(thR.right), labelLeft: lt?.l, labelRight: lt?.r, thAlign: getComputedStyle(th).textAlign, tdAlign: cells[0] ? getComputedStyle(cells[0]).textAlign : null, cellStartMin: Math.min(...starts), cellStartMax: Math.max(...starts), cellEndMax: ends.length ? Math.max(...ends) : null, cut };
      });
      return { viewport: innerWidth, tableW: Math.round(document.querySelector('main table')?.getBoundingClientRect().width), scrollerClient: scroller?.clientWidth, scrollerScroll: scroller?.scrollWidth, hScroll: scroller ? scroller.scrollWidth > scroller.clientWidth + 1 : null, cols };
    });
    out[`widths_${cols}_${w}`] = m; await sh(`list-${cols}-${w}`, false); save();
  }
  await page.setViewportSize({ width: 1500, height: 1000 });
});
await step('restore', async () => { await goList(); const b = vis(page.getByRole('button', { name: /^Columns/ })).first(); await b.click(); await page.waitForTimeout(1000);
  for (const c of ['Departure', 'Type', 'Currency']) { const li = vis(page.locator('[role=menu] li[role=menuitem]')).filter({ hasText: new RegExp('^' + c + '$') }).first(); if (await li.locator('input').isChecked()) { await li.click(); await page.waitForTimeout(800); } }
  await page.keyboard.press('Escape'); await page.waitForTimeout(800); await page.mouse.click(5, 500); out.restored = { columns: clean(await vis(page.locator('main button[aria-label^="Columns"]')).first().innerText().catch(() => '?')), headers: await headers(), pager: await pager() }; });
out.blocked = log; save();
console.log(JSON.stringify(out, null, 1).slice(0, 4000));
await browser.close();
