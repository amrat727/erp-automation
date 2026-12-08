// 6 Dec 2026 (READ-ONLY): where an agent invoice is generated - Accounts > Transactions screens, uninvoiced list, create-invoice dialog (not saved; probe-lib blocks writes).
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/'); await page.waitForTimeout(7000);
await page.getByText('Accounts', { exact: true }).first().click(); await page.waitForTimeout(1000);
await page.getByText('Transactions', { exact: true }).first().click(); await page.waitForTimeout(1500);
console.log('NAV after Transactions:', clean(await page.locator('nav, aside').first().innerText()).slice(0, 600));
const links = await page.locator('nav a, aside a').evaluateAll(as => as.map(a => a.innerText.trim() + ' -> ' + a.getAttribute('href')).filter(s => /accounts/i.test(s)));
console.log('ACCOUNTS LINKS:', JSON.stringify(links));
const inv = links.find(l => /invoice/i.test(l));
if (inv) { await page.goto(inv.split(' -> ')[1]); await page.waitForTimeout(8000); console.log('INVOICE PAGE:', clean(await page.locator('main').innerText()).slice(0, 1500)); await page.screenshot({ path: 'screenshots/res6dec/agent-invoices.png' });
  const btns = (await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean); console.log('BUTTONS:', JSON.stringify(btns));
  const add = page.locator('main').getByRole('button', { name: /new|add|create|generate/i }).first();
  if (await add.count()) { await add.click(); await page.waitForTimeout(3000); const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible, main').last(); console.log('CREATE FORM:', clean(await d.innerText()).slice(0, 1500)); await page.screenshot({ path: 'screenshots/res6dec/agent-invoice-new.png' }); }
}
const r = await page.evaluate(async () => { const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, ''); const g = async p => { const x = await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok } }); return x.status + ' ' + (await x.text()).slice(0, 1200); }; return { un: await g('/accounts/agent-invoices/uninvoiced'), list: await g('/accounts/agent-invoices?Page=1&PageSize=3') }; });
console.log('UNINVOICED:', r.un.replace(/\s+/g, ' ')); console.log('INVOICES:', r.list.replace(/\s+/g, ' '));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
