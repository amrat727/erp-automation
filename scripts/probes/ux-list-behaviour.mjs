// 15 Dec 2026 (READ-ONLY, DMC): what a real user does on every LIST screen, and whether it works:
//  1. column search: click the header, type part of the first row's value, check every row left contains it (and "no results" is shown for junk)
//  2. sort: click "Sort by X" -> rows in order (asc), again -> reverse
//  3. pagination: next page shows different rows, "x–y of N" is right
//  4. open the first row -> a record / panel opens (no blank page, no error)
// Saves are BLOCKED. Output: reports/UX-Review/lists.json
// Usage: node scripts/probes/ux-list-behaviour.mjs [fromIndex] [toIndex]
import fs from 'fs';
import { open } from '../lib/probe-lib.mjs';
const OUT = 'reports/UX-Review'; fs.mkdirSync(OUT + '/shots', { recursive: true });
const screens = JSON.parse(fs.readFileSync('reports/tooltip-map/screens.json', 'utf-8'));
const from = Number(process.argv[2] || 0), to = Number(process.argv[3] || 999);
const prev = fs.existsSync(OUT + '/lists.json') ? JSON.parse(fs.readFileSync(OUT + '/lists.json', 'utf-8')) : {};
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1366, height: 768 });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const W = ms => page.waitForTimeout(ms);
const rows = () => page.locator('main tbody tr');
const colTexts = (i) => page.evaluate(i => [...document.querySelectorAll('main tbody tr')].map(r => (r.children[i]?.innerText || '').replace(/\s+/g, ' ').trim()), i);
const headers = () => page.evaluate(() => [...document.querySelectorAll('main thead th')].map(t => t.innerText.replace(/\s+/g, ' ').trim()));
const pagerText = () => page.locator('main').getByText(/\d+\s*[–-]\s*\d+\s+of\s+\d+/).first().innerText().catch(() => '');
const isSorted = (a, dir) => {
  const v = a.filter(Boolean); if (v.length < 3) return null;
  const num = v.every(x => /^-?[\d,.]+(\s|$)/.test(x)), key = x => num ? parseFloat(x.replace(/,/g, '')) : x.toLowerCase();
  for (let i = 1; i < v.length; i++) { const c = num ? key(v[i - 1]) - key(v[i]) : key(v[i - 1]).localeCompare(key(v[i])); if (dir === 'asc' ? c > 0 : c < 0) return false; }
  return true;
};

for (const sc of screens.slice(from, to)) {
  const res = { group: sc.group, name: sc.name, url: sc.url, issues: [], checks: [] };
  try {
    await page.goto(sc.url); await W(4000);
    await rows().first().waitFor({ timeout: 15000 }).catch(() => {}); await W(1000);
    if (/\/login/.test(page.url())) { res.error = 'session expired'; prev[sc.url] = res; break; }
    const n = await rows().count(); const hs = await headers(); res.rows = n; res.headers = hs;
    if (!n) { res.checks.push('no table rows - not a list (or empty)'); prev[sc.url] = res; fs.writeFileSync(OUT + '/lists.json', JSON.stringify(prev, null, 1)); console.log(`${sc.name}: no rows`); continue; }
    const before = await pagerText(); res.pager = before;

    // 1. column search (headers that open a "Search <col>" box)
    for (let i = 0; i < hs.length; i++) {
      const h = hs[i]; if (!h) continue;
      const box = page.locator(`main input[placeholder="Search ${h.toLowerCase()}" i], main input[placeholder="Search ${h}" i]`).first();
      if (!(await box.count())) continue;
      const vals = (await colTexts(i)).filter(v => v && v.length >= 3);
      if (!vals.length) continue;
      const word = vals[Math.min(1, vals.length - 1)].split(/\s+/).find(w => w.length >= 3)?.slice(0, 6) || vals[0].slice(0, 4);
      const th = page.locator('main thead th').nth(i);
      await th.hover().catch(() => {});
      await th.locator('[aria-label$="change filter"]').first().click({ force: true }).catch(() => {}); await W(800);
      if (!(await box.isVisible().catch(() => false))) { res.issues.push(`search "${h}": box exists but does not open on header click`); await page.keyboard.press('Escape'); continue; }
      await box.fill(word); await W(4500);
      const after = await colTexts(i), bad = after.filter(v => v && !v.toLowerCase().includes(word.toLowerCase()));
      const chk = { col: h, word, rowsBefore: n, rowsAfter: after.length, notMatching: bad.slice(0, 4) };
      if (!after.length) res.issues.push(`search "${h}" = "${word}" (taken from the list) returns NO rows`);
      else if (bad.length) res.issues.push(`search "${h}" = "${word}" leaves ${bad.length} rows that don't contain it: ${bad.slice(0, 3).join(' | ')}`);
      await box.fill('zzqx-no-such'); await W(4000);
      const junk = await rows().count(), junkText = await page.locator('main').innerText();
      chk.junkRows = junk; chk.emptyMessage = /no (data|records|results|rows|matches)|nothing/i.test(junkText);
      if (junk > 0 && !/no (data|records|results|rows|matches)|nothing/i.test(junkText)) res.issues.push(`search "${h}" with junk text still shows ${junk} rows`);
      await box.fill(''); await W(3500); await page.keyboard.press('Escape'); await W(300);
      res.checks.push(chk);
    }
    // 2. sort
    for (let i = 0; i < hs.length; i++) {
      const sortBtn = page.locator('main thead th').nth(i).getByRole('button', { name: /^Sort by/ });
      if (!(await sortBtn.count())) continue;
      await sortBtn.first().click().catch(() => {}); await W(4000);
      const a1 = await colTexts(i); const s1 = isSorted(a1, 'asc'), d1 = isSorted(a1, 'desc');
      await sortBtn.first().click().catch(() => {}); await W(4000);
      const a2 = await colTexts(i); const s2 = isSorted(a2, 'asc'), d2 = isSorted(a2, 'desc');
      const chk = { sort: hs[i], first: a1.slice(0, 4), second: a2.slice(0, 4), ok1: s1 || d1, ok2: s2 || d2 };
      if (s1 === false && d1 === false) res.issues.push(`sort "${hs[i]}" (1st click) not in order: ${a1.slice(0, 5).join(' | ')}`);
      if (JSON.stringify(a1) === JSON.stringify(a2) && new Set(a1).size > 2) res.issues.push(`sort "${hs[i]}" 2nd click does not change the order`);
      res.checks.push(chk);
      await sortBtn.first().click().catch(() => {}); await W(2500);
    }
    // 3. pagination
    const m = before.match(/(\d+)\s*[–-]\s*(\d+)\s+of\s+(\d+)/);
    if (m && +m[3] > +m[2]) {
      const p1 = await colTexts(0);
      const next = page.getByRole('button', { name: /next page|^next$|go to next/i }).first();
      if (await next.count()) {
        await next.click(); await W(4500);
        const p2 = await colTexts(0), after = await pagerText();
        res.checks.push({ page2: after, sameRows: JSON.stringify(p1) === JSON.stringify(p2) });
        if (JSON.stringify(p1) === JSON.stringify(p2)) res.issues.push('next page shows the same rows');
        await page.getByRole('button', { name: /previous page|^previous$|go to previous/i }).first().click().catch(() => {}); await W(3000);
      } else res.issues.push(`more rows (${m[3]}) than shown but no Next page button found`);
    }
    // 4. open first row
    const urlBefore = page.url();
    await rows().first().locator('td').nth(1).click().catch(() => {}); await W(6000);
    const opened = page.url() !== urlBefore || await page.locator('[role=dialog]:visible, aside:visible').count();
    const t = await page.locator('main').innerText().catch(() => '');
    res.checks.push({ openRow: !!opened, url: page.url().replace(/^https:\/\/[^/]+/, '') });
    if (/something went wrong|error occurred|not found|undefined/i.test(t.slice(0, 3000))) res.issues.push('opening the first row shows an error text');
    await page.screenshot({ path: `${OUT}/shots/list-${slug(sc.name)}-open.png` });
  } catch (e) { res.error = String(e).slice(0, 200); }
  prev[sc.url] = res; fs.writeFileSync(OUT + '/lists.json', JSON.stringify(prev, null, 1));
  console.log(`${sc.group} > ${sc.name}: rows=${res.rows} checks=${res.checks.length} issues=${res.issues.length} ${res.issues.slice(0, 2).join(' || ')} ${res.error || ''}`);
  if (res.error === 'session expired') break;
}
if (log.length) fs.writeFileSync(OUT + '/lists-blocked-writes.log', log.join('\n'));
await browser.close();
