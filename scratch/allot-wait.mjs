import { open } from '../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/suppliers/398/products'); await page.waitForTimeout(7000);
await page.getByRole('tab', { name: 'Allotment', exact: true }).first().click();
const t0 = Date.now(); await page.getByText('W Abu Dhabi - Yas Island 2026-27 Allotment').first().waitFor({ timeout: 60000 }).catch(() => console.log('NOT SHOWN after 60 s'));
console.log('shown after', ((Date.now() - t0) / 1000).toFixed(1), 's');
await page.screenshot({ path: 'scratch/final-allotment2.png' }); console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
