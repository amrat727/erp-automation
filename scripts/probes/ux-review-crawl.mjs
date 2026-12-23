// 15 Dec 2026 (READ-ONLY, DMC): "real user" UX review. Opens every screen of reports/Tooltip-Map/screens.json at a laptop (1366x768)
// and a desktop (1920x1080) size, takes a screenshot, and records: page title, column headers, buttons, horizontal scroll,
// text cut off / spilling, elements covering each other, empty states, "undefined"/"null"/NaN on screen, console errors and failed API calls.
// Saves are BLOCKED (probe-lib). Output: reports/UX-Review/crawl.json + reports/UX-Review/shots/.
// Usage: node scripts/probes/ux-review-crawl.mjs [fromIndex] [toIndex]
import fs from 'fs';
import { open } from '../lib/probe-lib.mjs';
const OUT = 'reports/UX-Review'; fs.mkdirSync(OUT + '/shots', { recursive: true });
const screens = JSON.parse(fs.readFileSync('reports/Tooltip-Map/screens.json', 'utf-8'));
const from = Number(process.argv[2] || 0), to = Number(process.argv[3] || 999);
const prev = fs.existsSync(OUT + '/crawl.json') ? JSON.parse(fs.readFileSync(OUT + '/crawl.json', 'utf-8')) : {};
const log = []; const { browser, page } = await open({ log });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
const failed = []; page.on('response', r => { if (r.status() >= 400 && /apiproxy|pilottest/.test(r.url())) failed.push(`${r.status()} ${r.request().method()} ${r.url().replace(/^https:\/\/[^/]+/, '').slice(0, 120)}`); });

const inspect = () => page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight, out = { cut: [], outside: [], overlap: [], words: [] };
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0; };
  const leaves = [...document.querySelectorAll('main *, header *, nav *')].filter(el => vis(el) && el.childElementCount === 0 && el.textContent.trim());
  for (const el of leaves) {
    const s = getComputedStyle(el), r = el.getBoundingClientRect(), t = el.textContent.trim().slice(0, 50);
    if (el.scrollWidth > el.clientWidth + 2 && s.overflow !== 'visible' && s.textOverflow !== 'ellipsis' && !el.closest('[title]')) out.cut.push(t);
    if (r.right > vw + 2 && !el.closest('[class*=overflow-x], [class*=scroll], table')) out.outside.push(t);
  }
  // buttons / inputs covering each other (both visible, intersect by > 40%)
  const ctl = [...document.querySelectorAll('main button, main input, main select, main a, main [role=combobox]')].filter(vis).slice(0, 250);
  for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) {
    const a = ctl[i].getBoundingClientRect(), b = ctl[j].getBoundingClientRect();
    if (ctl[i].contains(ctl[j]) || ctl[j].contains(ctl[i])) continue;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 0 && h > 0 && w * h > 0.4 * Math.min(a.width * a.height, b.width * b.height)) out.overlap.push(`${(ctl[i].innerText || ctl[i].placeholder || ctl[i].ariaLabel || ctl[i].tagName).trim().slice(0, 30)} / ${(ctl[j].innerText || ctl[j].placeholder || ctl[j].ariaLabel || ctl[j].tagName).trim().slice(0, 30)}`);
  }
  const main = document.querySelector('main') || document.body, txt = main.innerText;
  for (const w of ['undefined', 'null', 'NaN', 'Invalid Date', '[object Object]', 'lorem', 'TODO', 'test test']) if (new RegExp(`\\b${w.replace(/[[\]]/g, '\\$&')}\\b`, 'i').test(txt)) out.words.push(w);
  const ths = [...main.querySelectorAll('thead th')].filter(vis).map(t => t.innerText.trim());
  const wide = [...main.querySelectorAll('thead th')].filter(vis).filter(t => t.getBoundingClientRect().width > vw * 0.35).map(t => t.innerText.trim());
  const table = main.querySelector('table'), tw = table ? table.scrollWidth : 0, tcw = table ? (table.parentElement.clientWidth) : 0;
  return {
    title: (main.querySelector('h1, h2')?.innerText || document.title).trim(),
    columns: ths, wideColumns: wide, tableScroll: tw > tcw + 2 ? `${tw}>${tcw}` : '',
    rows: main.querySelectorAll('tbody tr').length,
    buttons: [...new Set([...main.querySelectorAll('button')].filter(vis).map(b => (b.innerText || b.ariaLabel || b.title || '').replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 40),
    pageHScroll: document.documentElement.scrollWidth > vw + 2 ? `${document.documentElement.scrollWidth}>${vw}` : '',
    pageHeight: document.documentElement.scrollHeight, vh,
    empty: /no (data|records|results|rows)|nothing (here|to show)/i.test(txt),
    ...out, cut: [...new Set(out.cut)].slice(0, 12), outside: [...new Set(out.outside)].slice(0, 12), overlap: [...new Set(out.overlap)].slice(0, 12),
  };
});

for (const sc of screens.slice(from, to)) {
  const res = { group: sc.group, name: sc.name, url: sc.url, sizes: {} };
  for (const [label, w, h] of [['laptop', 1366, 768], ['desktop', 1920, 1080]]) {
    errors.length = 0; failed.length = 0;
    try {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(sc.url); await page.waitForTimeout(8000);
      if (/\/login/.test(page.url())) { res.error = 'session expired (login page)'; break; }
      const r = await inspect();
      r.shot = `shots/${slug(sc.group + '-' + sc.name)}-${label}.png`;
      await page.screenshot({ path: `${OUT}/${r.shot}`, fullPage: false });
      r.consoleErrors = [...new Set(errors)].slice(0, 8); r.failedApi = [...new Set(failed)].slice(0, 8);
      res.sizes[label] = r;
    } catch (e) { res.sizes[label] = { error: String(e).slice(0, 200) }; }
  }
  prev[sc.url] = res; fs.writeFileSync(OUT + '/crawl.json', JSON.stringify(prev, null, 1));
  const L = res.sizes.laptop || {};
  console.log(`${sc.group} > ${sc.name}: ${res.error || ''} rows=${L.rows} hscroll=${L.pageHScroll || '-'} table=${L.tableScroll || '-'} cut=${(L.cut || []).length} overlap=${(L.overlap || []).length} words=${(L.words || []).join('/')} api=${(L.failedApi || []).length}`);
  if (res.error) break;
}
if (log.length) fs.writeFileSync(OUT + '/blocked-writes.log', log.join('\n'));
await browser.close();
