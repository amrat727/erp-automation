// READ ONLY: Recon account form details (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/bankreconaccounts'); await page.waitForTimeout(9000);
await page.getByRole('button', { name: 'Add Reconciliation Account' }).click(); await page.waitForTimeout(4000);
const d = page.locator('[role=dialog]').last();
await d.getByText('Add a GL account').first().click().catch(e => console.log('noadd', e.message.slice(0, 80))); await page.waitForTimeout(2000);
console.log((await d.innerText()).replace(/\s+/g, ' '));
const ctrls = await d.locator('input, [role=combobox], button, [role=checkbox], [role=switch]').evaluateAll(es => es.map(e => [e.tagName, e.getAttribute('type'), e.getAttribute('role'), e.getAttribute('placeholder'), e.getAttribute('aria-label'), e.value, e.innerText?.slice(0, 30)].join(' | ')));
console.log(ctrls.join('\n'));
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-reconacc-form.png' });
await browser.close();
