// X1-X3 (READ ONLY): ERP screens of the matrix at 1366 and 1920 wide: screenshot + inspect(); clicks tabs inside supplier 603, agent 832, reservation 852.
import fs from 'fs'; import { session } from './lib.mjs'; import { inspect, flags } from './x-inspect.mjs';
const SH = 'reports/Setup-Matrix-Validation/shots/'; const { browser, page } = await session({ allowWrites: false });
const vis = l => l.filter({ visible: true }); const res = {};
const TARGETS = (process.env.ONLY ? process.env.ONLY.split(',') : null) || ['/suppliers/603/overview#tabs', '/suppliers/603/products#tabs', '/contracts', '/price-rules', '/agents/832/overview#tabs', '/reservations', '/reservations/852#tabs'];
const slug = s => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 50);
async function grab(name, w) { await page.waitForTimeout(2500); const r = await page.evaluate(inspect); const k = `${name} @${w}`; res[k] = { flags: flags(r), tables: r.tables.map(t => ({ head: t.head, width: t.width, container: t.container, cols: t.cols.map(c => `${c.h}:${c.w}/${c.used}${c.hAlign !== 'left' && c.hAlign !== 'start' ? ' h=' + c.hAlign : ''} c=${c.cAligns}`) })) };
  await page.screenshot({ path: `${SH}X-${slug(name)}-${w}.png`, fullPage: true }); console.log('##', k, res[k].flags.length, 'flags'); }
for (const w of (process.env.WIDTHS || '1366,1920').split(',').map(Number)) {
  await page.setViewportSize({ width: w, height: w === 1366 ? 768 : 1080 });
  for (const t of TARGETS) { const [url, tabs] = t.split('#');
    try { await page.goto(url); await page.waitForTimeout(9000); await grab(url, w);
      if (tabs) { const names = (await vis(page.getByRole('tab')).allInnerTexts()).map(s => s.trim()).filter(Boolean);
        for (const n of names.slice(1)) { const tb = vis(page.getByRole('tab', { name: n, exact: true })).first(); if (!(await tb.count())) continue; await tb.click().catch(() => {}); await page.waitForTimeout(4000); await grab(url + ' > ' + n, w);
          // second-level tabs (e.g. products > contracts / allotments / promotions)
          const sub = (await vis(page.getByRole('tab')).allInnerTexts()).map(s => s.trim()).filter(s => s && !names.includes(s));
          for (const sn of sub) { const st = vis(page.getByRole('tab', { name: sn, exact: true })).first(); await st.click().catch(() => {}); await page.waitForTimeout(3500); await grab(url + ' > ' + n + ' > ' + sn, w); } } }
    } catch (e) { res[`${url} @${w}`] = { error: String(e).slice(0, 200) }; } } }
fs.writeFileSync('scratch/mx27/x-erp-ui.json', JSON.stringify(res, null, 1)); await browser.close();
