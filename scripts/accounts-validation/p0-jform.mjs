// READ ONLY: inspect the Add Journal Voucher form controls; try the account picker; nothing saved (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/journals'); await page.waitForTimeout(9000);
await page.getByRole('button', { name: 'Add Journal Voucher' }).click(); await page.waitForTimeout(5000);
const dlg = page.locator('[role=dialog]').last();
const ctrls = await dlg.locator('input, textarea, [role=combobox], button').evaluateAll(es => es.map(e => [e.tagName, e.getAttribute('type'), e.getAttribute('role'), e.getAttribute('name'), e.getAttribute('placeholder'), e.getAttribute('aria-label'), e.value, (e.closest('.MuiFormControl-root,.MuiTextField-root')?.querySelector('label')?.innerText || ''), e.innerText?.slice(0, 30)].join(' | ')));
console.log(ctrls.join('\n'));
// account picker on line 1
const combos = dlg.getByRole('combobox');
console.log('combos', await combos.count());
await combos.first().click(); await page.waitForTimeout(1500); await page.keyboard.type('6200', { delay: 50 }); await page.waitForTimeout(2500);
console.log('OPTIONS', (await page.getByRole('option').allInnerTexts()).slice(0, 10));
await page.keyboard.press('Escape');
await dlg.screenshot({ path: 'reports/Accounts-Validation/shots/p0-journal-form.png' });
await browser.close();
