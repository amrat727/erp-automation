import { open } from '../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const calls = []; page.on('response', async r => { if (/\/agent\/agents(\?|$)/.test(r.url())) calls.push(r.status() + ' ' + r.url().replace(/^.*\/agent/, '/agent') + ' ' + (await r.text().catch(() => '')).slice(0, 120)); });
await page.goto('/agents');
const ok = await page.getByText('Al Noor Travel', { exact: false }).first().waitFor({ timeout: 40000 }).then(() => true).catch(() => false);
console.log('SHOWN', ok); console.log(calls.join('\n'));
console.log((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1200));
if (ok) { await page.getByText('Al Noor Travel', { exact: false }).first().click(); await page.waitForTimeout(6000); console.log('URL', page.url()); console.log('TABS', await page.getByRole('tab').allInnerTexts()); }
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
