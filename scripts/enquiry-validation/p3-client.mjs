// ENQ-000030: Create Client (live), then open Create Quote / Create Reservation and list what they offer (not saved).
import { session, shot, rec, toast, clean } from './lib.mjs';
import fs from 'fs';
const REF = process.env.REF || 'ENQ-000030', ID = REF.replace(/\D/g, '').replace(/^0+/, '');
const { browser, page, log, api } = await session();
const vis = l => l.filter({ visible: true }); const out = {};
await page.goto('/enquiries'); await page.waitForTimeout(9000);
await vis(page.getByRole('tab', { name: /^All/ })).first().click(); await page.waitForTimeout(4000);
await vis(page.locator('tbody tr')).filter({ hasText: REF }).first().click(); await page.waitForTimeout(7000);
await vis(page.getByRole('button', { name: 'Create Quote' })).first().waitFor({ timeout: 90000 });
console.log('BUTTONS', (await vis(page.getByRole('button')).allInnerTexts()).filter(Boolean).slice(-14).join(' / ')); await page.screenshot({ path: 'reports/Enquiry-Validation/shots/dbg-30-live.png' });
if (!process.env.SKIP_CLIENT) {
  await vis(page.getByRole('button').filter({ hasText: /^Create Client$/ })).first().click(); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]').filter({ visible: true }).last();
  out.clientDialog = clean(await d.innerText().catch(() => '(no dialog)'));
  out.clientInputs = await d.locator('input,textarea').evaluateAll(els => els.map(e => `${e.getAttribute('placeholder') || e.getAttribute('aria-label') || e.name}=${e.value}`)).catch(() => []);
  await page.screenshot({ path: 'reports/Enquiry-Validation/shots/p3-create-client-dialog.png' });
  const n0 = api.length;
  const btn = d.getByRole('button').filter({ hasNotText: /^Cancel$/ }).last(); out.clientBtn = (await btn.innerText()).trim(); await btn.click(); await page.waitForTimeout(6000);
  out.clientToast = await toast(page); out.clientCalls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 400)}`);
  out.afterClient = clean(await page.locator('body').innerText()).split('Page 1 of').pop().slice(0, 1500);
  await shot(page, 'p3-after-create-client');
}
for (const name of ['Create Quote', 'Create Reservation']) {
  await vis(page.getByRole('button').filter({ hasText: new RegExp('^' + name + '$') })).first().click(); await page.waitForTimeout(3500);
  const d = page.locator('[role=dialog]').filter({ visible: true }).last();
  out[name] = { text: clean(await d.innerText()), inputs: await d.locator('input').evaluateAll(els => els.map(e => `${e.getAttribute('placeholder') || e.getAttribute('aria-label') || ''}=${e.value}`)) };
  const combos = d.getByRole('combobox'); out[name].combos = [];
  for (let i = 0; i < await combos.count(); i++) { await combos.nth(i).click(); await page.waitForTimeout(2500); out[name].combos.push((await page.getByRole('option').allInnerTexts()).slice(0, 25)); await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
  await page.screenshot({ path: `reports/Enquiry-Validation/shots/p3-${name.replace(/ /g, '-').toLowerCase()}-dialog.png` });
  await d.getByRole('button', { name: 'Cancel' }).click().catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(1500);
}
fs.writeFileSync(`scratch/enq23/p3-client-${ID}.json`, JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 7000)); await browser.close();
