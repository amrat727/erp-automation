// Agent created from an enquiry (Create Client) has no product access: Access > Products > Edit > switch on PRODUCTS > Save.
//   AGENT=831 PRODUCTS="Hotel,Activity" node scripts/enquiry-validation/p4-agent-access.mjs
import { session, shot, clean } from './lib.mjs';
const { AGENT, PRODUCTS = 'Hotel,Activity' } = process.env;
const { browser, page, log, api } = await session();
await page.goto(`/agents/${AGENT}`); await page.waitForTimeout(10000);
await page.getByRole('tab', { name: /^Access/ }).click(); await page.waitForTimeout(6000);
const main = page.locator('main');
console.log('BEFORE', clean(await main.innerText()).replace(/\s+/g, ' ').match(/Products \d+ of \d+ on.{0,300}/)?.[0]);
await main.getByRole('button', { name: /^Edit$/ }).first().click(); await page.waitForTimeout(2500);
const all = await main.getByRole('checkbox').evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.closest('label')?.innerText || '').trim()));
console.log('CHECKBOXES', all.filter(Boolean).slice(0, 40).join(' | '));
for (const p of PRODUCTS.split(',')) { const cb = main.getByRole('checkbox', { name: p, exact: true }).first(); console.log(p, 'found', await cb.count(), 'checked', await cb.isChecked().catch(() => '?')); if ((await cb.count()) && !(await cb.isChecked())) await cb.click(); await page.waitForTimeout(600); }
await shot(page, `p4-agent${AGENT}-access-edit`);
await main.getByRole('button', { name: /^Save/ }).first().click(); await page.waitForTimeout(7000);
console.log('AFTER', clean(await main.innerText()).replace(/\s+/g, ' ').match(/Products \d+ of \d+ on.{0,300}/)?.[0]);
await shot(page, `p4-agent${AGENT}-access-after`);
console.log(api.filter(c => !/ai\/history/.test(c.url)).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 200)}`).join('\n'));
await browser.close();
