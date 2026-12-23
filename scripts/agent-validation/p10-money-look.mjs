// READ-ONLY: reservation RES Accounting tab (due, invoice prefill) + agent ID Financials (credit used / available, ledger). Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832, RES = process.env.RES || 833, TAG = process.env.TAG || 'm1';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true }); const out = {};
const main = () => vis(page.locator('main')).last();
try {
  await page.goto(`/reservations/${RES}`); await vis(page.getByRole('tab', { name: /^Accounting/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await vis(page.getByRole('tab', { name: /^Accounting/ })).first().click(); await page.waitForTimeout(5000);
  const t = clean(await main().innerText()); out.accounting = t.slice(t.indexOf('Accounting'), t.indexOf('Accounting') + 2500); await shot(page, `p10-${TAG}-res-accounting`);
  const inv = vis(page.getByRole('button', { name: /Invoice/ })).first(); out.invoiceButtons = (await vis(page.getByRole('button')).allInnerTexts()).map(clean).filter(x => /invoice|receipt|pay/i.test(x));
  if (process.env.OPENINV && await inv.count()) { await inv.click(); await page.waitForTimeout(4000); const d = vis(page.locator('[role=dialog]')).last(); out.invoiceForm = clean(await ((await d.count()) ? d : main()).innerText()).slice(0, 2500); out.invoiceInputs = await ((await d.count()) ? d : main()).locator('input').filter({ visible: true }).evaluateAll(e => e.map(x => `${x.placeholder || x.getAttribute('aria-label') || x.name}=${x.value}`)); await shot(page, `p10-${TAG}-invoice-form`); }
  await page.goto(`/agents/${ID}/financials`); await page.waitForTimeout(9000);
  for (const sec of ['Credit Requests', 'Ledger']) { const h = vis(main().getByText(sec, { exact: true })).first(); if (await h.count()) { await h.click(); await page.waitForTimeout(3000); } }
  const f = clean(await main().innerText()); out.financials = f.slice(f.indexOf('Currencies'), f.indexOf('Currencies') + 2500); await shot(page, `p10-${TAG}-agent-financials`);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, `p10-${TAG}-error`); }
fs.writeFileSync(`scratch/agt23/p10-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 6000));
await browser.close();
