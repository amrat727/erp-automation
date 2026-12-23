// READ-ONLY (saves blocked): the supplier further down the line, as an accounts / reservations user.
// Payables (supplier view) for Bastakiya, Supplier Statement for Bastakiya, Payables Accrual, Enter Supplier Invoice currency list,
// reservation 000833 service line + documents. Screens only; nothing is saved.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page, log } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true }); const mainT = async () => clean(await vis(page.locator('main')).last().innerText());
const out = {};
async function pickSupplier(re, q) { const i = vis(page.locator('main input')).filter({ hasNot: page.locator('[type=number]') });
  const c = vis(page.locator('main').getByPlaceholder(/supplier/i)).first(); const box = (await c.count()) ? c : vis(page.locator('main input[role=combobox]')).first();
  await box.click(); await box.fill(q); await page.waitForTimeout(2500); const o = vis(page.getByRole('option')).filter({ hasText: re }).first(); out['opts ' + q] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 8); await o.click(); await page.waitForTimeout(4000); }
const step = async (n, f) => { try { await f(); } catch (e) { out[n + ' error'] = String(e).slice(0, 300); await shot(page, `p8-${n}-error`, false); } };
await step('payables', async () => { await page.goto('/payables'); await page.waitForTimeout(9000);
  await vis(page.locator('main').getByRole('button', { name: 'Supplier', exact: true })).first().click(); await page.waitForTimeout(3000);
  out.payablesForm = (await mainT()).slice(0, 800); await pickSupplier(/Bastakiya/, 'Bastakiya'); out.payables = (await mainT()).slice(0, 3000); await shot(page, 'p8-payables-bastakiya'); });
if (!process.env.SKIP) await step('statement', async () => { await page.goto('/supplierstatements'); await page.waitForTimeout(9000);
  await pickSupplier(/Bastakiya/, 'Bastakiya'); out.statement = (await mainT()).slice(0, 4000); await shot(page, 'p8-statement-bastakiya'); });
if (!process.env.SKIP) await step('accrual', async () => { await page.goto('/payablesaccrual'); await page.waitForTimeout(12000); out.accrual = (await mainT()).slice(0, 3000); await shot(page, 'p8-accrual'); });
await step('supinv', async () => { await page.goto('/supplierinvoices'); await page.waitForTimeout(9000);
  await page.getByRole('button', { name: 'Enter Supplier Invoice' }).click(); await page.waitForTimeout(4000);
  const d = vis(page.locator('[role=dialog]')).last(); const cb = d.getByRole('combobox').first(); await cb.click(); await cb.fill('Bastakiya'); await page.waitForTimeout(2500); await vis(page.getByRole('option')).filter({ hasText: /Bastakiya/ }).first().click(); await page.waitForTimeout(3000);
  out.supinvForm = clean(await d.innerText()).slice(0, 2500);
  const cur = vis(d.locator('xpath=.//*[normalize-space(text())="Currency"]/following::input[1]')).first();
  if (await cur.count()) { out.supinvCurrency = await cur.inputValue(); await cur.click(); await page.waitForTimeout(1500); out.supinvCurrencyOptions = await vis(page.getByRole('option')).allInnerTexts(); await page.keyboard.press('Escape'); }
  await shot(page, 'p8-supinv-bastakiya'); });
if (!process.env.SKIP) await step('res833', async () => { await page.goto('/reservations/833'); await page.waitForTimeout(12000); out.res833 = (await mainT()).slice(0, 3500); await shot(page, 'p8-res833');
  const docs = vis(page.getByRole('button', { name: /Documents|Print|Voucher/ })).first(); if (await docs.count()) { out.docBtn = await docs.innerText(); await docs.click(); await page.waitForTimeout(2500); out.docMenu = (await vis(page.locator('[role=menu], [role=listbox], [role=dialog]')).allInnerTexts()).map(clean); await shot(page, 'p8-res833-docs', false); await page.keyboard.press('Escape'); } });
out.blocked = log.filter(l => /BLOCKED (POST|PUT|DELETE)/.test(l)).map(l => l.slice(0, 200));
fs.writeFileSync('scratch/sup23/p8.json', JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out)) console.log('#####', k, '\n', (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 1500));
await browser.close();
