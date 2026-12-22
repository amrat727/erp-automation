// READ ONLY: Playground Finance tables + Ctrl K search results + Finance menu items
import { open, text } from '../../scripts/lib/probe-lib.mjs';
import fs from 'fs';
const log = []; const { browser, page } = await open({ log }); const out = {};
await page.goto('/playground/new'); await page.waitForTimeout(10000);
await page.locator('main').getByText(/^Finance · \d+$/).first().click().catch(e => out.err1 = e.message); await page.waitForTimeout(3000);
out.financeTables = (await text(page)).slice(0, 2500);
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-playground-finance.png', fullPage: true }).catch(() => {});
await page.goto('/dashboard'); await page.waitForTimeout(8000);
await page.getByText('Finance', { exact: true }).first().click(); await page.waitForTimeout(1500);
out.financeMenu = (await page.locator('nav, aside, [class*=Drawer]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-finance-menu.png', fullPage: true }).catch(() => {});
out.search = {};
for (const q of ['trial balance', 'ledger', 'profit', 'balance sheet', 'statement']) {
  await page.getByText('Search', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  await page.keyboard.type(q); await page.waitForTimeout(4000);
  await page.screenshot({ path: `reports/Accounts-Validation/shots/p0-search-${q.replace(/ /g, '-')}.png` }).catch(() => {});
  out.search[q] = (await page.locator('[role=dialog]').last().innerText().catch(() => 'no dialog')).replace(/\s+/g, ' ').slice(0, 500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
}
fs.writeFileSync('scratch/acct22/p0-find2.json', JSON.stringify(out, null, 1));
await browser.close();
