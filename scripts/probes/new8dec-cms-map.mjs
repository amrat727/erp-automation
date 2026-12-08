// 8 Dec 2026 (READ-ONLY): open every Portal CMS menu item; print its URL, the portal-content / portal API calls it makes
// and save the JS bundles to scratch/cms-bundles.txt. Run with SESSION_FILE for Sandbox (has live content) or DMC.
import fs from 'fs';
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const urls = new Set(), calls = [];
page.on('response', async r => {
  const u = r.url(); if (/\.js(\?|$)/.test(u)) urls.add(u);
  if (/portal|cms|template|branding|scheduler/i.test(u) && /\/pilot\//.test(u) && r.request().method() === 'GET') calls.push(u.replace(/^.*\/pilot/, '') + ' -> ' + (await r.text().catch(() => '')).slice(0, 900));
});
const ITEMS = (process.env.ONLY || 'Overview,Sponsored Offers,Deal Cards,Login Slider,Branding,Listing Layout,Package Options,Documents,Checkout Fields,Email Templates,Scheduler,Storefront').split(',');
for (const t of ITEMS) {
  calls.length = 0;
  await page.goto('/dashboard'); await page.waitForTimeout(5000);
  await page.locator('text=Portal CMS >> visible=true').first().click(); await page.waitForTimeout(1200);
  await page.getByText(t, { exact: true }).locator('visible=true').last().click().catch(() => console.log('no menu', t));
  await page.waitForTimeout(9000);
  const where = page.url().replace(/^https:\/\/[^/]+/, '');
  console.log(`\n## ${t} ${where}\n${calls.join('\n')}\nTEXT: ${(await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 600)}`);
}
let all = ''; for (const u of urls) all += '\n//FILE ' + u + '\n' + await (await fetch(u)).text();
fs.writeFileSync('scratch/cms-bundles.txt', all);
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
