// Read-only: agent portal (Sahil Chauhan) Bookings list and the booking REF, to compare with the ERP.
import { b2b } from '../lib/b2b-lib.mjs';
import fs from 'fs';
const REF = process.env.REF || '000829', TAG = process.env.TAG || 'R2';
const { browser, page } = await b2b();
const clean = s => s.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
const out = { REF };
try {
  await page.goto('/'); await page.waitForTimeout(8000); out.home = page.url();
  if (/login/.test(page.url())) throw new Error('portal session expired');
  await page.goto('/bookings'); await page.waitForTimeout(8000); await page.getByText(new RegExp('^' + (process.env.FILTER || 'Upcoming') + '$')).first().click().catch(() => {}); await page.waitForTimeout(5000); for (let k = 0; k < 6 && !(await page.locator('body').innerText()).includes(REF); k++) { const nx = page.getByRole('button', { name: /next page/i }).first(); if (!(await nx.count()) || await nx.isDisabled()) break; await nx.click(); await page.waitForTimeout(4000); }
  out.listUrl = page.url();
  const t = clean(await page.locator('body').innerText()); const i = t.indexOf(REF); out.listRow = i >= 0 ? t.slice(Math.max(0, i - 200), i + 400) : 'NOT FOUND in list: ' + t.slice(0, 800);
  await page.screenshot({ path: `reports/Reservation-Validation/shots/p6-${TAG}-portal-list.png`, fullPage: true });
  if (i >= 0) { await page.getByText('#' + REF, { exact: true }).filter({ visible: true }).first().click().catch(async () => { await page.locator('tr, [role=row], a').filter({ hasText: '#' + REF }).filter({ visible: true }).first().click(); }); await page.waitForTimeout(7000); out.detailUrl = page.url(); out.detail = clean(await page.locator('main').or(page.locator('body')).first().innerText()).slice(0, 3000); await page.screenshot({ path: `reports/Reservation-Validation/shots/p6-${TAG}-portal-detail.png`, fullPage: true }); }
} catch (e) { out.error = String(e).slice(0, 300); await page.screenshot({ path: `reports/Reservation-Validation/shots/p6-${TAG}-portal-error.png` }); }
fs.writeFileSync(`scratch/res23/p6-${TAG}-portal.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
