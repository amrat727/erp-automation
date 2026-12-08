import { open } from '../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
for (const [p, n] of [['/portal-cms/offers', 'offers'], ['/portal-cms/deals', 'deals'], ['/portal-cms/branding', 'branding'], ['/portal-cms/storefront?tab=pages', 'pages'], ['/portal-cms/storefront?tab=seo', 'seo']]) {
  await page.goto(p); await page.waitForTimeout(10000);
  await page.screenshot({ path: `scratch/cms-${n}.png` });
  console.log(`## ${n}: ${(await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 700)}`);
}
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
