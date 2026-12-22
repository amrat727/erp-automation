// READ ONLY: Bank Reconciliation screen (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/bankreconciliation'); await page.waitForTimeout(10000);
console.log('PAGE', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
console.log('BTNS', (await buttons(page)).join(' / '));
console.log('INPUTS', (await page.locator('main input:visible').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; '));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-bankrec.png', fullPage: true });
const btn = page.getByRole('button', { name: /New|Start|Add/ }).first();
if (await btn.count()) { await btn.click(); await page.waitForTimeout(4000); const d = page.locator('[role=dialog]:visible').last();
  console.log('DIALOG', (await d.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 1200));
  console.log('DINPUTS', (await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value)).catch(() => [])).join(' ; '));
  await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-bankrec-new.png' }); }
await browser.close();
