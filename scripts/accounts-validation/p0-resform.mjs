// READ ONLY: Reservation create form (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/reservations'); await page.waitForTimeout(10000);
console.log('BUTTONS', (await buttons(page)).join(' / '));
const b = page.locator('main button:visible').filter({ hasText: /Add|New|Create/ }).first(); console.log('click', await b.innerText());
await b.click(); await page.waitForTimeout(6000);
const d = page.locator('[role=dialog]:visible').last(); const sc = (await d.count()) ? d : page.locator('main');
console.log(page.url()); console.log((await sc.innerText()).replace(/\s+/g, ' ').slice(0, 2000));
const ins = await sc.locator('input, textarea').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + e.type + '/' + (e.getAttribute('role') || '') + '=' + e.value));
console.log('INPUTS', ins.join(' ; '));
await sc.screenshot({ path: 'reports/Accounts-Validation/shots/p0-reservation-form.png' }).catch(() => {});
await browser.close();
