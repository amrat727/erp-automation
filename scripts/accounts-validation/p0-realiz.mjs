// READ ONLY: /realizations list + add form (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/realizations'); await page.waitForTimeout(9000);
console.log('LIST', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 800));
const b = (await buttons(page)); console.log('BTNS', b.join(' / '));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-realizations.png', fullPage: true });
await page.getByRole('button', { name: /^Add/ }).first().click(); await page.waitForTimeout(4000);
const d = page.locator('[role=dialog]:visible').last();
console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 800));
console.log('INPUTS', (await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '=' + e.value))).join(' ; '));
const combos = d.getByRole('combobox'); for (let i = 0; i < await combos.count(); i++) { await combos.nth(i).click(); await page.waitForTimeout(1500); console.log('COMBO', i, (await page.getByRole('option').allInnerTexts()).join(' | ').slice(0, 600)); await page.keyboard.press('Escape'); }
await d.screenshot({ path: 'reports/Accounts-Validation/shots/p0-realization-form.png' });
await browser.close();
