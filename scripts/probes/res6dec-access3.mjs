// 6 Dec 2026 (READ-ONLY): text of the Products card on QA agent 496 after the e2e save.
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.goto('/agents/496/access'); await page.waitForTimeout(8000);
const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
console.log('PRODUCTS CARD:', t.slice(t.lastIndexOf('On-behalf activity'), t.lastIndexOf('On-behalf activity') + 400));
console.log('match elements:', JSON.stringify(await page.locator('main').getByText(/of \d+ on/).allInnerTexts()));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
