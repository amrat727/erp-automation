// READ-ONLY: sidebar Contracts screen - columns, search, filters, sort, column alignment, tooltips, rows with odd names.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = {};
try {
  await page.goto('/contracts'); await page.waitForTimeout(10000); out.url = page.url();
  const t = clean(await main().innerText()); out.top = t.slice(0, 1500);
  out.headers = await vis(main().locator('thead th')).allInnerTexts();
  out.rows = await vis(main().locator('tbody tr')).count();
  out.align = await main().evaluate(m => { const ths = [...m.querySelectorAll('thead th')]; const tr = m.querySelector('tbody tr'); if (!tr) return []; const tds = [...tr.querySelectorAll('td')];
    return ths.map((th, i) => { const td = tds[i]; if (!td) return null; const a = th.getBoundingClientRect(), b = td.getBoundingClientRect(); const thTxt = th.querySelector('span,div') || th; const tdTxt = td.firstElementChild || td;
      return `${th.innerText.trim() || '#' + i}: th ${getComputedStyle(th).textAlign} x=${Math.round(thTxt.getBoundingClientRect().x)} / td ${getComputedStyle(td).textAlign} x=${Math.round(tdTxt.getBoundingClientRect().x)}`; }); });
  out.firstRows = (await vis(main().locator('tbody tr')).allInnerTexts()).slice(0, 8).map(s => s.replace(/\s+/g, ' ').slice(0, 220));
  out.rolled = (await vis(main().locator('tbody tr')).allInnerTexts()).filter(s => /rolled|copy|\(\d\)/i.test(s)).map(s => s.replace(/\s+/g, ' ').slice(0, 220)).slice(0, 8);
  out.tooltips = await page.evaluate(() => [...document.querySelectorAll('main svg[data-testid*="Info"], main [aria-label*="info" i]')].length);
  out.buttons = (await vis(main().getByRole('button')).allInnerTexts()).filter(Boolean).slice(0, 40);
  out.inputs = await main().evaluate(m => [...m.querySelectorAll('input')].filter(e => e.getBoundingClientRect().width).map(e => `${e.placeholder || e.getAttribute('aria-label') || e.type}`));
  await shot(page, 'p13-contracts-list');
  const s = vis(main().locator('input[placeholder*="Search" i]')).first(); if (await s.count()) { await s.fill('Al Wasl'); await page.waitForTimeout(4000); out.searchAlWasl = (await vis(main().locator('tbody tr')).allInnerTexts()).map(x => x.replace(/\s+/g, ' ').slice(0, 200)); await shot(page, 'p13-search-alwasl'); await s.fill(''); await page.waitForTimeout(3000); }
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, 'p13-error'); }
fs.writeFileSync('scratch/con23/p13.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 7000));
await browser.close();
