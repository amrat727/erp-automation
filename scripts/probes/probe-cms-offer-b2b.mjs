// Helper (WRITES - QA record only, deleted at the end): publishes a QA sponsored offer, then watches the B2B home / Flights search for up to 4 min and prints what the B2B portal API returns for sponsored offers.
import { open } from '../lib/probe-lib.mjs';
import { chromium } from '@playwright/test';
const log = []; const { browser, page } = await open({ allowWrites: true, log });
const name = `QA Auto Offer ${Date.now().toString(36).toUpperCase()}`;
const d = () => page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last();
await page.goto('/portal-cms/offers');
await page.getByRole('button', { name: 'Add Sponsored Offer' }).first().click({ timeout: 90000 });
await d().locator('input[aria-label="Heading"]').fill(name);
await d().locator('input[aria-label="Sponsor"]').fill('QA Auto Sponsor'); await d().locator('textarea[aria-label="Subtitle"]').fill('QA Auto subtitle'); await d().locator('input[aria-label="Badge"]').fill('QA Badge'); await d().locator('input[aria-label="From price"]').fill('123');
await d().locator('input[type=file]').first().setInputFiles('tests/portal-cms/fixtures/qa-photo.png');
await page.waitForTimeout(4000);
await d().getByRole('button', { name: 'Save and Publish' }).click(); await page.waitForTimeout(4000);
const t0 = Date.now();
const b = await chromium.launch(); const ctx = await b.newContext({ baseURL: 'https://b2b.nexgenpilot.com', storageState: '../b2b-automation/playwright/.auth/b2b.json', viewport: { width: 1500, height: 950 } }); const p = await ctx.newPage();
const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.message.slice(0, 200)));
const bodies = []; p.on('response', async r => { if (/runasp|api/.test(r.url()) && /spot|sponsor|portal|deal|content|offer/i.test(r.url())) bodies.push(`${r.status()} ${r.url().replace(/^https:\/\/[^/]+/, '')} :: ${(await r.text().catch(() => '')).slice(0, 700)}`); });
let hit = null;
for (let i = 0; i < 16 && !hit; i++) {
  bodies.length = 0;
  await p.goto('/'); await p.waitForTimeout(5000);
  const txt = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const sp = txt.split('SPONSORED')[1]?.slice(0, 60) ?? '(no SPONSORED on page)';
  console.log(`t+${Math.round((Date.now() - t0) / 1000)}s home sponsored: ${sp}`);
  if (txt.includes(name)) hit = i;
  if (i === 0 || i === 6 || hit != null) console.log('API CALLS\n' + bodies.join('\n'));
  if (!hit) await p.waitForTimeout(5000);
}
console.log('SHOWN ON HOME:', hit != null, '| B2B console errors:', JSON.stringify([...new Set(errs)].slice(0, 6)));
await p.goto('/search/flight'); await p.waitForTimeout(6000);
console.log('FLIGHT SEARCH sponsored:', ((await p.locator('body').innerText()).replace(/\s+/g, ' ').split('SPONSORED')[1] ?? '(none)').slice(0, 80));
await b.close();
await page.goto('/portal-cms/offers'); await page.waitForTimeout(5000);
const o = page.locator('button[aria-label^="Open QA Auto"]').first();
if (await o.count()) { const q = o.locator('xpath=..'); await q.hover(); await q.locator('button[aria-label=Delete]').click({ force: true }); await page.locator('.swal2-confirm').click(); await page.waitForTimeout(3000); }
console.log('QA left', await page.locator('button[aria-label^="Open QA Auto"]').count());
await browser.close();
