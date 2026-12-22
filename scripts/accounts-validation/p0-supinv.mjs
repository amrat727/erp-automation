// READ ONLY: Enter Supplier Invoice for Bastakiya > Add from To Be Invoiced (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
import { pick } from './post-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/supplierinvoices'); await page.waitForTimeout(9000);
await page.getByRole('button', { name: 'Enter Supplier Invoice' }).click(); await page.waitForTimeout(4000);
const d = page.locator('[role=dialog]:visible').last();
console.log('INPUTS', (await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; '));
await pick(page, d.getByRole('combobox').first(), 'Bastakiya', /Bastakiya/);
await page.waitForTimeout(2000);
await d.getByRole('button', { name: 'Add from To Be Invoiced' }).click(); await page.waitForTimeout(5000);
const t = page.locator('[role=dialog]:visible').last();
console.log('TBI', (await t.innerText()).replace(/\s+/g, ' ').slice(0, 1500));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-supinv-tbi.png', fullPage: true });
await browser.close();
