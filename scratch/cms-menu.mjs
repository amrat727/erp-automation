import { open } from '../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/dashboard'); await page.waitForTimeout(7000);
await page.locator('text=Portal CMS >> visible=true').first().click(); await page.waitForTimeout(2000);
const links = await page.locator('a:visible').evaluateAll(as => as.map(a => [a.innerText.trim(), a.getAttribute('href')]).filter(([t, h]) => h && h.length > 1));
console.log(JSON.stringify(links));
await page.screenshot({ path: 'scratch/cms-menu.png' }); await browser.close();
