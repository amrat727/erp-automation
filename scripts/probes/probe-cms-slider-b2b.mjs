// Helper (WRITES - QA record only): publishes a QA login photo, watches the B2B sign-in page for it (up to 120 s) and prints how it is built, then deletes it.
import { open } from '../lib/probe-lib.mjs';
import { chromium } from '@playwright/test';
const log = []; const { browser, page } = await open({ allowWrites: true, log });
const name = `QA Auto Photo ${Date.now().toString(36).toUpperCase()}`;
const d = () => page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last();
await page.goto('/portal-cms/slider');
await page.getByRole('button', { name: 'Add Login Photo' }).first().click({ timeout: 90000 });
await d().locator('input[aria-label="Name"]').fill(name);
await d().locator('input[type=file]').first().setInputFiles('tests/portal-cms/fixtures/qa-photo.png');
await page.waitForTimeout(4000);
await d().getByRole('button', { name: 'Save and Publish' }).click(); await page.waitForTimeout(4000);
console.log('SLIDER PAGE', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 300));
const b = await chromium.launch(); const anon = await (await b.newContext({ baseURL: 'https://b2b.nexgenpilot.com', viewport: { width: 1500, height: 950 } })).newPage();
const apiCalls = []; anon.on('response', r => { if (/portal|slider|login|content|branding/i.test(r.url()) && !/\.(js|css|woff)/.test(r.url())) apiCalls.push(`${r.status()} ${r.url().slice(0, 140)}`); });
let found = false;
for (let i = 0; i < 12 && !found; i++) {
  await anon.goto('/login'); await anon.waitForTimeout(4000);
  const info = await anon.evaluate(() => ({ imgs: [...document.images].map(i => i.src.slice(0, 120)), bgs: [...document.querySelectorAll('*')].map(e => getComputedStyle(e).backgroundImage).filter(x => x && x !== 'none').map(x => x.slice(0, 140)) }));
  found = JSON.stringify(info).includes('uploads');
  console.log(`try ${i}`, JSON.stringify(info).slice(0, 400));
  if (!found) await anon.waitForTimeout(6000);
}
console.log('FOUND', found, '\nAPI', [...new Set(apiCalls)].join('\n'));
await b.close();
// cleanup
await page.goto('/portal-cms/slider'); await page.waitForTimeout(5000);
const o = page.locator('button[aria-label^="Open QA Auto"]').first();
if (await o.count()) { const p = o.locator('xpath=..'); await p.hover(); await p.locator('button[aria-label=Delete]').click({ force: true }); await page.locator('.swal2-confirm').click(); await page.waitForTimeout(3000); }
console.log('QA left', await page.locator('button[aria-label^="Open QA Auto"]').count());
await browser.close();
