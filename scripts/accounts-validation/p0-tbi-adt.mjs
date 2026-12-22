// READ ONLY: Enter Supplier Invoice > Arabian Dunes Tours > To Be Invoiced > add 000819 tour line; read cost account shown (writes blocked, nothing posted)
import { open } from '../../scripts/lib/probe-lib.mjs';
import { pick } from './post-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/supplierinvoices'); await page.waitForTimeout(9000);
await page.getByRole('button', { name: 'Enter Supplier Invoice' }).click(); await page.waitForTimeout(4000);
const d = page.locator('[role=dialog]:visible').last();
await pick(page, d.getByRole('combobox').first(), 'Arabian Dunes', /Arabian Dunes Tours/); await page.waitForTimeout(2000);
await d.getByRole('button', { name: 'Add from To Be Invoiced' }).click(); await page.waitForTimeout(5000);
console.log('TBI', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 1500));
const row = d.locator('tr').filter({ hasText: '000819' }).first();
if (await row.count()) { await row.locator('input[type=checkbox]').first().check(); await d.getByRole('button', { name: /^Add \d+ Lines?$/ }).click(); await page.waitForTimeout(2500);
  console.log('LINE', JSON.stringify(await d.locator('input').evaluateAll(es => es.slice(-6).map(e => (e.getAttribute('placeholder') || '') + '=' + e.value)))); }
else console.log('000819 TOUR NOT IN TO BE INVOICED');
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-tbi-arabian-dunes.png' });
await browser.close();
