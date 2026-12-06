// Retest 4 Dec 2026 (READ-ONLY): Dashboard Look-to-book ratio (KAN-199)
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
page.setDefaultTimeout(30000);
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto('/dashboard'); await page.getByText(/^Overview$/).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(4000);
await page.getByRole('tab', { name: /^Look-to-book/ }).first().click().catch(() => page.getByText('Look-to-book', { exact: true }).first().click());
await page.waitForTimeout(45000);
const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
console.log(t.slice(t.indexOf('Look-to-book'), t.indexOf('Look-to-book') + 700));
await page.screenshot({ path: 'screenshots/rt4dec/KAN-199-look-to-book.png' });
await browser.close();
