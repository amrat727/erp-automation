// 8 Dec 2026 (READ-ONLY, NEW company): screenshots of W Abu Dhabi Content (gallery), a room product, the approved contract (and whether
// "Unsaved changes" shows before any edit), Allotment and Promotions tabs.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const shot = async n => page.screenshot({ path: `scratch/final-${n}.png`, fullPage: false });
await page.goto('/suppliers/398'); await page.waitForTimeout(8000); await shot('overview');
await page.getByRole('tab', { name: 'Content', exact: true }).first().click(); await page.waitForTimeout(5000);
await page.getByText(/images|gallery|photos/i).first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(1500); await shot('content');
await page.getByRole('tab', { name: 'Products', exact: true }).first().click(); await page.waitForTimeout(5000);
await page.getByText('Wonderful Room', { exact: true }).first().click(); await page.waitForTimeout(6000); await shot('room');
console.log('ROOM PAGE IMAGES', await page.locator('main img').count());
await page.goto('/suppliers/398/products'); await page.waitForTimeout(7000);
await page.getByRole('tab', { name: 'Contract', exact: true }).first().click(); await page.waitForTimeout(5000);
await page.getByText('W Abu Dhabi - Yas Island 2026-27 Net').first().click(); await page.waitForTimeout(8000);
const t = await page.locator('main').innerText();
console.log('UNSAVED AT LOAD:', /Unsaved changes/.test(t), '| missing prices:', /prices are missing/.test(t), '| status:', t.match(/2026-27 Net\s*\n?\s*(\w+)/)?.[1]); await shot('contract');
for (const tab of ['Allotment', 'Promotions']) { await page.goto('/suppliers/398/products'); await page.waitForTimeout(6000); await page.getByRole('tab', { name: tab, exact: true }).first().click(); await page.waitForTimeout(5000); await shot(tab.toLowerCase()); console.log(tab, (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(-400)); }
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
