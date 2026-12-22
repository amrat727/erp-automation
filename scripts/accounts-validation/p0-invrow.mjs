// READ ONLY: actions on agent invoice row / detail (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const NUM = process.argv[2] || 'INV-2026-00030';
const log = []; const { browser, page } = await open({ log });
await page.goto('/agentinvoices'); await page.waitForTimeout(9000);
const row = page.locator('main tr').filter({ hasText: NUM }).first();
console.log('ROW', (await row.innerText()).replace(/\s+/g, ' '));
await row.getByText(NUM).click(); await page.waitForTimeout(5000);
const d = page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible').last();
console.log('DETAIL', (await d.innerText().catch(() => page.locator('main').innerText())).replace(/\s+/g, ' ').slice(0, 1500));
console.log('BTNS', JSON.stringify(await d.locator('button:visible').allInnerTexts()));
await page.screenshot({ path: `reports/Accounts-Validation/shots/p0-invoice-detail-${NUM}.png`, fullPage: true });
await browser.close();
