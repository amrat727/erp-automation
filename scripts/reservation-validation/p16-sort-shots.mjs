// 30 Dec READ-ONLY: screenshot evidence for Status / Type / Currency / Name sorting on the Reservations list.
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, log } = await start(1700, 1000);
const out = {};
const waitRows = async () => { await page.waitForTimeout(1500); for (let i = 0; i < 40; i++) { if (!(await vis(page.locator('main [role=progressbar], main .MuiCircularProgress-root, main .MuiLinearProgress-root')).count())) break; await page.waitForTimeout(1000); } await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(3000); await page.waitForTimeout(3000); for (let i = 0; i < 20; i++) { if (!(await vis(page.locator('main .MuiSkeleton-root')).count())) break; await page.waitForTimeout(1000); } await page.waitForTimeout(1500); };
const col = async h => { const hs = await vis(page.locator('main thead th')).evaluateAll(e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim())); const i = hs.findIndex(x => x.startsWith(h)); return vis(page.locator(`main tbody tr td:nth-child(${i + 1})`)).allInnerTexts().then(a => a.map(s => s.trim())); };
for (const c of (process.env.COLS || 'Type,Currency,Name').split(',')) {
  await page.goto('/reservations'); await vis(page.getByRole('button', { name: /Add Reservation/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(800); for (const cc of ['Departure', 'Type', 'Currency']) { const li = vis(page.locator('[role=menu] li[role=menuitem]')).filter({ hasText: new RegExp('^' + cc + '$') }).first(); if (!(await li.locator('input').isChecked())) { await li.click(); await page.waitForTimeout(700); } } await page.keyboard.press('Escape'); await waitRows();
  const b = vis(page.getByRole('button', { name: `Sort by ${c}`, exact: true })).first();
  await b.click(); await waitRows(); out[c + ' A-Z'] = await col(c); await sh(`sort-${c}-AZ`, false);
  await b.click(); await waitRows(); out[c + ' Z-A'] = await col(c); await sh(`sort-${c}-ZA`, false);
  fs.writeFileSync('scratch/res29/p16-sort-shots3.json', JSON.stringify(out, null, 1));
}
out.blocked = log; fs.writeFileSync('scratch/res29/p16-sort-shots3.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out));
await browser.close();
