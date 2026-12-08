// 8 Dec 2026 (READ-ONLY, NEW company): open every Core sub-module screen from the menu and print its row count ("x–y of N" / "no records").
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const MENU = {
  Application: ['Currency', 'Role', 'Language', 'Theme', 'Status', 'Feedback Question', 'Sales Channel'],
  Region: ['Country', 'State', 'City', 'Market', 'Landmark', 'Province', 'Airport', 'Desk Location'],
  Product: ['Product Type', 'Product Class', 'Room Type', 'View Type', 'Supplement', 'Allotment', 'Addon', 'Excursion Setup', 'Amenity', 'Room Category'],
  Resource: ['Resource Type', 'Personnel', 'Asset', 'Resource Mapping'],
  Organization: ['Branch', 'Department'],
};
const out = [];
for (const [grp, subs] of Object.entries(MENU)) for (const sub of subs) {
  await page.goto('/dashboard'); await page.waitForTimeout(5000);
  try {
    await page.getByText('Core', { exact: true }).first().click(); await page.waitForTimeout(500);
    await page.getByText(grp, { exact: true }).first().click(); await page.waitForTimeout(500);
    await page.getByText(sub, { exact: true }).first().click(); await page.waitForTimeout(7000);
  } catch (e) { out.push(`${grp} > ${sub}: MENU NOT FOUND`); continue; }
  const t = clean(await page.locator('main').innerText().catch(() => ''));
  const n = t.match(/\d+\s*[–-]\s*\d+ of (\d+)/)?.[1] ?? t.match(/\((\d+)\)/)?.[1];
  const empty = /no records|no questions yet|nothing here|no data/i.test(t);
  out.push(`${(grp + ' > ' + sub).padEnd(34)} ${page.url().replace(/^https:\/\/[^/]+/, '').padEnd(26)} rows ${n ?? '?'}${empty ? '  EMPTY' : ''}${n == null && !empty ? '  | ' + t.slice(0, 160) : ''}`);
}
console.log(out.join('\n'));
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
