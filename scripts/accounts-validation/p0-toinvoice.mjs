// READ ONLY: Agent Invoices > To Invoice > our reservation 000819 > invoice form as prefilled (writes blocked)
import { open } from '../../scripts/lib/probe-lib.mjs';
const REF = process.argv[2] || '000819';
const log = []; const { browser, page } = await open({ log });
await page.goto('/agentinvoices'); await page.waitForTimeout(9000);
await page.getByRole('button', { name: /To Invoice/ }).click(); await page.waitForTimeout(5000);
const d = page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible').last();
await d.locator('tbody, [class*=Content]').last().evaluate(e => e.scrollTop = 1e6).catch(() => {}); await page.mouse.wheel(0, 3000); await page.waitForTimeout(2000); const t = (await d.innerText()).replace(/\s+/g, ' '); const i = t.indexOf(REF); console.log('ROWS', (t.match(/\d{6} /g) || []).length, 'has', i); console.log('TOINV head', t.slice(0, 300)); console.log('ROW', t.slice(Math.max(0, i - 50), i + 250));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-toinvoice.png', fullPage: true });
const row = d.locator('tr, li, [class*=row]').filter({ hasText: REF }).first();
console.log('row buttons', JSON.stringify(await row.locator('button').evaluateAll(b => b.map(x => x.innerText.trim() || x.getAttribute('aria-label')))));
await row.getByText('Raise Invoice').first().click(); await page.waitForTimeout(5000);
const f = page.locator('[role=dialog]:visible').last();
console.log('FORM', (await f.innerText()).replace(/\s+/g, ' ').slice(0, 1500));
const ins = await f.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '=' + e.value));
console.log('INPUTS', ins.join(' ; '));
await f.screenshot({ path: `reports/Accounts-Validation/shots/p0-invoice-form-${REF}.png` });
await browser.close();
