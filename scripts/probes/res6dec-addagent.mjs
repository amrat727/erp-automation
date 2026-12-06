// 6 Dec 2026 (READ-ONLY): Add Agent form fields on v1.0.2. Saves blocked (probe-lib); nothing is submitted.
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto('/agents'); await page.waitForTimeout(7000);
await page.locator('main').getByRole('button', { name: 'Add Agent', exact: true }).first().click(); await page.waitForTimeout(6000);
console.log('URL', page.url());
console.log(JSON.stringify(await page.locator('main label:visible, main input:visible, main [role=combobox]:visible, main button:visible').evaluateAll(es => es.map(e => `${e.tagName}|${(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40)}|ph=${e.getAttribute('placeholder') || ''}|aria=${e.getAttribute('aria-label') || ''}|role=${e.getAttribute('role') || ''}|type=${e.type || ''}`))));
await page.screenshot({ path: 'screenshots/res6dec/add-agent.png', fullPage: true });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
