// READ ONLY: Payables > choose Bastakiya > see open invoices + Pay form (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
import { pick } from './post-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/payables'); await page.waitForTimeout(9000);
await pick(page, page.getByPlaceholder('Choose a supplier'), 'Bastakiya', /Bastakiya/); await page.waitForTimeout(8000);
console.log('PAGE', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
console.log('BTNS', (await buttons(page)).join(' / '));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-payables-bastakiya.png', fullPage: true });
const pay = page.locator('main button:visible').filter({ hasText: /^Pay/ }).first(); console.log('pay btn', await pay.innerText().catch(() => 'none'));
await pay.click(); await page.waitForTimeout(5000);
const d = page.locator('[role=dialog]:visible').last();
console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 1200));
console.log('INPUTS', (await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; '));
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-pay-form.png' });
await browser.close();
