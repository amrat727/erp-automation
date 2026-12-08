// 8 Dec 2026 (READ-ONLY, NEW company): open the first room of W Abu Dhabi on the Products tab and screenshot it.
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({});
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/suppliers/398/products'); await page.waitForTimeout(9000);
await page.getByText('Wonderful Room').first().click().catch(e => console.log('no room', e.message)); await page.waitForTimeout(5000);
console.log(clean(await page.locator('main').innerText()).replace(/^.*?Promotions/, '').slice(0, 2200));
await page.screenshot({ path: 'screenshots/acct7dec/sup-398-room.png', fullPage: true });
await browser.close();
