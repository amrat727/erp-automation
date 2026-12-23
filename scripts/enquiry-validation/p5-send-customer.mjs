// QT > Send to Customer (name + e-mail) like a user. Only to @example.invalid.
import { session, shot, toast, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || '227', EMAIL = process.env.TO, TAG = process.env.TAG || `q${ID}-send`;
if (!/@example\.invalid$/.test(EMAIL || '')) throw Error('only example.invalid');
const { browser, page, api } = await session();
const vis = l => l.filter({ visible: true }); const out = {};
await page.goto(`/quotes/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
await vis(page.getByRole('button').filter({ hasText: /^Send to Customer$/ })).first().click(); await page.waitForTimeout(3000);
const d = vis(page.locator('[role=dialog]')).last();
await d.getByPlaceholder('Enter customer email').fill(EMAIL);
const n0 = api.length; await d.getByRole('button', { name: 'Send' }).click();
for (let i = 0; i < 18 && await vis(page.getByRole('button').filter({ hasText: /^Send(ing)?…?\.{0,3}$/ })).count() && await d.isVisible().catch(() => false); i++) await page.waitForTimeout(5000);
out.toast = await toast(page); out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 1200)}`);
await shot(page, `p5-${TAG}-after`, false);
fs.writeFileSync(`scratch/enq23/p5-${TAG}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 4000)); await browser.close();
