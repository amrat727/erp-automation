// 30 Dec READ-ONLY: Reservations list sorting, paging, widths/alignment at 1366 + 1920 (old KAN-397).
// The list remembers quick filter / header filters / columns inside the browser session, so each step sets them explicitly.
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, tip, log } = await start(1500, 1000);
const out = {}; const save = () => fs.writeFileSync('scratch/res29/p16-list3.json', JSON.stringify(out, null, 1));
const step = async (k, fn) => { try { await fn(); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0].slice(0, 300); await sh('list3-err-' + k, false); await page.keyboard.press('Escape').catch(() => {}); } save(); };
const away = () => page.mouse.move(3, 990);
const waitRows = async () => { await page.waitForTimeout(2500); for (let i = 0; i < 20; i++) { if (!(await vis(page.locator('main .MuiSkeleton-root')).count())) break; await page.waitForTimeout(1000); } };
const pager = async () => clean(await vis(page.locator('main')).last().evaluate(m => { const t = m.innerText; const a = t.match(/\d+–\d+ of \d+/); const b = t.match(/Page \d+ of \d+/); return `${a ? a[0] : '?'} | ${b ? b[0] : '?'}`; }));
const headers = () => vis(page.locator('main thead th')).evaluateAll(e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
const grid = async () => { const h = await headers(); return vis(page.locator('main tbody tr')).evaluateAll((trs, h) => trs.map(tr => { const o = {}; [...tr.querySelectorAll('td')].forEach((td, i) => o[h[i] || 'c' + i] = td.innerText.replace(/\s+/g, ' ').trim()); return o; }), h); };
const setCols = async all => { await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(1000);
  for (const c of ['Departure', 'Type', 'Currency']) { const li = vis(page.locator('[role=menu] li[role=menuitem]')).filter({ hasText: new RegExp('^' + c + '$') }).first(); if ((await li.locator('input').isChecked()) !== all) { await li.click(); await page.waitForTimeout(700); } }
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000); };
const rpp = async n => { const s = vis(page.locator('main').getByText('Rows per page:').locator('xpath=following::*[@role="combobox" or @aria-haspopup="listbox"][1]')).first(); if (!(await s.count())) return 'none'; await s.click({ timeout: 15000 }); await page.waitForTimeout(800); await vis(page.getByRole('option', { name: String(n), exact: true })).first().click(); await waitRows(); return 'ok'; };
const goList = async (all = false) => { await page.goto('/reservations'); await vis(page.getByRole('button', { name: /Add Reservation/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(4000);
  const ca = vis(page.getByRole('button', { name: 'Clear All Filters' })).first(); if (await ca.count()) { await ca.click(); await waitRows(); }
  await page.locator('main button').filter({ hasText: /^All$/ }).first().click(); await waitRows(); await setCols(all); await waitRows(); };
await goList(true); out.start = { pager: await pager(), headers: await headers() };
await step('sorting', async () => { out.sort = {};
  const parse = (h, v) => /Arrival|Departure/.test(h) ? (Date.parse(v) || 0) : v;
  for (const c of ['Ref', 'Name', 'Status', 'Arrival', 'Departure', 'Agent', 'Type', 'Currency']) {
    const b = vis(page.getByRole('button', { name: `Sort by ${c}`, exact: true })).first(); if (!(await b.count())) { out.sort[c] = 'no sort button'; continue; }
    const S = {};
    for (const dir of ['click1', 'click2', 'click3']) { await b.click(); await waitRows(); await page.waitForTimeout(1500); const g = await grid(); const key = Object.keys(g[0] || {}).find(k => k.startsWith(c)) || c; S[dir] = g.slice(0, 5).map(r => r[key]);
      const vals = g.map(r => parse(c, r[key])); const cmp = (a, b2) => typeof a === 'number' ? a - b2 : String(a).localeCompare(String(b2), undefined, { numeric: true, sensitivity: 'base' });
      S[dir + 'Order'] = vals.every((v, i) => !i || cmp(vals[i - 1], v) <= 0) ? 'asc' : vals.every((v, i) => !i || cmp(vals[i - 1], v) >= 0) ? 'desc' : 'NOT SORTED';
      await b.hover(); await page.waitForTimeout(600); S[dir + 'Tip'] = await tip(); await away(); }
    out.sort[c] = S; save(); }
});
await step('paging', async () => { await goList(false); out.paging = { start: await pager() };
  const nx = vis(page.getByRole('button', { name: 'Go to next page' })).first(); const pv = vis(page.getByRole('button', { name: 'Go to previous page' })).first();
  out.paging.prevDisabledOnFirst = await pv.isDisabled(); const r1 = (await grid()).map(r => r.Ref);
  await nx.click(); await waitRows(); out.paging.page2 = await pager(); const r2 = (await grid()).map(r => r.Ref); out.paging.overlap = r1.filter(x => r2.includes(x)); out.paging.p1 = [r1[0], r1.at(-1)]; out.paging.p2 = [r2[0], r2.at(-1)];
  await pv.click(); await waitRows(); out.paging.backTo = await pager();
  out.paging.firstLastButtons = await vis(page.getByRole('button', { name: /last page|first page/i })).count();
  await rpp(25); out.paging.after25 = { pager: await pager(), rows: (await grid()).length }; await rpp(10);
});
await step('widths', async () => {
  for (const all of [false, true]) for (const w of [1366, 1920]) {
    await page.setViewportSize({ width: w, height: 900 }); await goList(all); await page.waitForTimeout(2000);
    const m = await page.evaluate(() => {
      const ths = [...document.querySelectorAll('main thead th')].filter(t => t.getBoundingClientRect().width > 0);
      const trs = [...document.querySelectorAll('main tbody tr')].filter(t => t.getBoundingClientRect().width > 0).slice(0, 10);
      const tl = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() && n.parentElement.getBoundingClientRect().width > 0 ? 1 : 3 }); const n = w.nextNode(); if (!n) return null; const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right) }; };
      const fb = el => { const c = [...el.querySelectorAll('*')].find(x => { const b = x.getBoundingClientRect(); return b.width > 0 && (x.tagName === 'svg' || x.children.length === 0); }); return c ? Math.round(c.getBoundingClientRect().left) : null; };
      const tbl = document.querySelector('main table'); let sc = tbl?.parentElement; while (sc && sc.scrollWidth <= sc.clientWidth + 1 && sc !== document.body) sc = sc.parentElement;
      const cols = ths.map((th, i) => { const lab = th.querySelector('[role=button]') || th; const lt = tl(lab); const thR = th.getBoundingClientRect(); const cells = trs.map(tr => tr.children[i]).filter(Boolean);
        const starts = cells.map(td => { const t = tl(td); const b = fb(td); return Math.min(t ? t.l : 1e9, b ?? 1e9); }).filter(v => v < 1e9);
        const cut = cells.filter(td => [td, ...td.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible')).map(td => ({ text: td.innerText.trim().slice(0, 60), title: !!(td.querySelector('[title]') || td.title) }));
        const outside = cells.filter(td => td.getBoundingClientRect().right > innerWidth).length;
        return { col: th.innerText.replace(/\s+/g, ' ').trim(), th: [Math.round(thR.left), Math.round(thR.right)], label: lt ? [lt.l, lt.r] : null, cellStart: starts.length ? [Math.min(...starts), Math.max(...starts)] : null, align: getComputedStyle(th).textAlign + '/' + (cells[0] ? getComputedStyle(cells[0]).textAlign : '-'), cut, outsideViewport: outside };
      });
      return { viewport: innerWidth, rows: trs.length, table: tbl ? [Math.round(tbl.getBoundingClientRect().left), Math.round(tbl.getBoundingClientRect().right)] : null, hScrollEl: sc && sc !== document.body ? `${sc.clientWidth}/${sc.scrollWidth}` : 'none', cols };
    });
    out[`widths_${all ? 'all' : 'default'}_${w}`] = m; await sh(`list3-${all ? 'all' : 'default'}-${w}`, false); save(); }
  await page.setViewportSize({ width: 1500, height: 1000 });
});
await step('restore', async () => { await goList(false); out.restored = { headers: await headers(), pager: await pager() }; });
out.blocked = log; save(); console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await browser.close();
