// 6 Dec 2026 (READ-ONLY): QA E2E agents' status + the Access tab (Products card) of QA agent 495 on v1.0.2. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/agents'); await page.waitForTimeout(7000);
await page.locator('main thead th').filter({ hasText: /^Name/ }).first().hover();
await page.getByPlaceholder(/Search name/i).fill('QA Auto Agent E2E'); await page.waitForTimeout(4000);
console.log('E2E agents not Blocked:', JSON.stringify((await page.locator('main tbody tr:visible').evaluateAll(rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()))).filter(t => !/Blocked/.test(t))), 'range', JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts()));
console.log('AgentPage-style search box count:', await page.locator('main thead input[placeholder="Search name"]').count(), 'visible:', await page.locator('main thead input[placeholder="Search name"]').isVisible().catch(() => false));
await page.goto('/agents/495/access'); await page.waitForTimeout(8000);
console.log('URL', page.url(), 'tabs', JSON.stringify((await page.getByRole('tab').allInnerTexts()).map(clean)));
const t = clean(await page.locator('main').innerText()); const i = t.indexOf('Access');
console.log('ACCESS TEXT:', t.slice(t.lastIndexOf('On-behalf activity'), t.lastIndexOf('On-behalf activity') + 1500));
console.log('ICON BUTTONS:', JSON.stringify(await page.locator('main button:visible').evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || '') + '/' + e.innerText.trim()).filter(s => s !== '/'))));
await page.screenshot({ path: 'screenshots/res6dec/agent-access.png', fullPage: true });
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
