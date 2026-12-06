// 6 Dec 2026 (READ-ONLY): what is agent 23 and its status after the e2e cleanup. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto("/agents"); await page.waitForTimeout(8000); await page.locator("main thead th").filter({ hasText: /^Name/ }).first().hover(); await page.getByPlaceholder(/Search name/i).fill("QVRLTS"); await page.waitForTimeout(4000); console.log(JSON.stringify(await page.locator("main tbody tr:visible").evaluateAll(rs => rs.map(r => r.innerText.replace(/s+/g, " ").trim()))));
console.log((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 900));
await page.screenshot({ path: 'screenshots/res6dec/agent23.png' });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
