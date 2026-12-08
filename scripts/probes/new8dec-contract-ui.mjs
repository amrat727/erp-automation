// 8 Dec 2026 (READ-ONLY, NEW company): open a contract in the UI, screenshot each tab, print payment-policy options. Usage: node ... <contractId>
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const id = process.argv[2];
await page.goto('/contracts'); await page.waitForTimeout(8000);
const row = page.getByText(/W Abu Dhabi - Yas Island 2026-27 Net/).first();
if (await row.count()) { await row.click(); await page.waitForTimeout(7000); }
console.log('URL', page.url());
await page.screenshot({ path: 'scratch/contract-main.png', fullPage: true });
const tabs = await page.getByRole('tab').allInnerTexts(); console.log('TABS', tabs);
for (const t of tabs) {
  await page.getByRole('tab', { name: t }).first().click().catch(() => {}); await page.waitForTimeout(2500);
  await page.screenshot({ path: `scratch/contract-${t.replace(/\W+/g, '_')}.png`, fullPage: true });
  if (/payment/i.test(t)) {
    const add = page.locator('main').getByRole('button', { name: /add/i }); if (await add.count()) { await add.first().click(); await page.waitForTimeout(1500); }
    const combos = page.getByRole('combobox'); for (let i = 0; i < await combos.count(); i++) { await combos.nth(i).click().catch(() => {}); await page.waitForTimeout(600); console.log('OPTIONS', i, await page.getByRole('option').allInnerTexts()); await page.keyboard.press('Escape'); }
  }
}
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
