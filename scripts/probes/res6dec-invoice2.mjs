// 6 Dec 2026 (READ-ONLY): Accounts > Agent Invoices page and its create form (not saved; probe-lib blocks writes).
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/'); await page.waitForTimeout(7000);
await page.getByText('Accounts', { exact: true }).first().click(); await page.waitForTimeout(800);
await page.getByText('Transactions', { exact: true }).first().click(); await page.waitForTimeout(800);
await page.getByText('Agent Invoices', { exact: true }).first().click(); await page.waitForTimeout(8000);
console.log('URL:', page.url());
console.log('PAGE:', clean(await page.locator('main').innerText()).slice(0, 1200));
console.log('BUTTONS:', JSON.stringify((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean)));
await page.screenshot({ path: 'screenshots/res6dec/agent-invoices.png' });
const add = page.locator('main').getByRole('button', { name: /^To Invoice/ }).first();
if (await add.count()) {
  await add.click(); await page.waitForTimeout(4000);
  const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible').last();
  const host = (await d.count()) ? d : page.locator('main');
  console.log('URL2:', page.url());
  console.log('CREATE:', clean(await host.innerText()).slice(0, 1800));
  console.log('INPUTS:', JSON.stringify(await host.locator('input, textarea').evaluateAll(es => es.map(e => [e.type, e.placeholder, e.value, e.getAttribute('aria-label'), e.required].join('|')))));
  await page.screenshot({ path: 'screenshots/res6dec/agent-invoice-new.png' });
}
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
