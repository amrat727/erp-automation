// 6 Dec 2026 (READ-ONLY): money screens - Record Receipt / Pay Supplier dialogs on reservation 000003, Transactions tab, agent Financials, Accounts menu. Saves blocked (probe-lib); dialogs closed with Cancel/Escape.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const dlgDump = async (name) => {
  const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible').last();
  await d.waitFor({ timeout: 15000 }).catch(() => {}); await page.waitForTimeout(2500);
  console.log(`== ${name} TEXT:`, clean(await d.innerText().catch(() => 'none')).slice(0, 1500));
  console.log(`== ${name} INPUTS:`, JSON.stringify(await d.locator('input, textarea, [role=combobox]').evaluateAll(es => es.map(e => [e.tagName, e.type, e.name, e.placeholder, e.value, e.getAttribute('aria-label'), e.required].join('|'))).catch(() => [])));
  for (const c of await d.locator('[role=combobox], input[placeholder^="Select"], input[placeholder^="Search"]').all()) {
    await c.click().catch(() => {}); await page.waitForTimeout(900);
    const o = (await page.getByRole('option').allInnerTexts()).map(clean); if (o.length) console.log(`== ${name} OPTIONS:`, JSON.stringify(o).slice(0, 600));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `screenshots/res6dec/money-${name}.png` });
  await d.getByRole('button', { name: /^Cancel$/ }).first().click().catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(800);
};
await page.goto('/reservations/3'); await page.waitForTimeout(9000);
await page.getByRole('tab', { name: /^Accounting/ }).click(); await page.waitForTimeout(3000);
console.log('ACCOUNTING:', clean(await page.locator('main').innerText()).replace(/^.*?Accounting/, 'Accounting').slice(0, 1200));
for (const b of ['Record Receipt', 'Pay Supplier']) { await page.getByRole('button', { name: b }).first().click(); await dlgDump(b.replace(' ', '')); }
for (const t of ['Payable', 'Transactions']) { await page.getByRole('tab', { name: new RegExp('^' + t) }).first().click().catch(() => {}); await page.waitForTimeout(2500); console.log(`== ${t}:`, clean(await page.locator('main').innerText()).replace(/^.*?Accounting/, '').slice(0, 900)); }
await page.goto('/agents/23/overview'); await page.waitForTimeout(8000);
await page.getByRole('tab', { name: 'Financials' }).first().click(); await page.waitForTimeout(4000);
console.log('AGENT 23 FINANCIALS:', clean(await page.locator('main').innerText()).slice(0, 1800));
await page.screenshot({ path: 'screenshots/res6dec/money-agent-financials.png' });
const nav = await page.locator('nav, aside').first().innerText().catch(() => '');
await page.getByText('Accounts', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1000);
console.log('ACCOUNTS MENU:', clean(await page.locator('nav, aside').first().innerText()).slice(0, 700));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
