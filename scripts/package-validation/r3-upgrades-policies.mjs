// 26 Dec retest, WRITES on our own package records only (105, 104, unpublished):
// 105: add transfer upgrade "DXB Airport to Dubai Hotel - Private Sedan" (Save Upgrades), add an alternate hotel (Save Alternates)  -> KAN-401
// 104: Policies > Edit, change the 30-15 days cancellation rule 25% -> 20% (Save)  -> KAN-273
// then read Audit History. SAVE=0 = explore only.
import { session, clean } from './lib.mjs';
import fs from 'fs';
const D = 'reports/Package-Validation/26dec/shots';
const shot = (p, n, full = true) => p.screenshot({ path: `${D}/${n}.png`, fullPage: full, timeout: 60000 }).catch(() => {});
const SAVE = process.env.SAVE !== '0'; const ONLY = process.env.ONLY || 'ABC';
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1200 });
const vis = l => l.filter({ visible: true });
const out = { saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp|apiproxy/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^https:\/\/[^/]+(\/pilot)?/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
const panel = () => vis(page.locator('main')).last();
const toast = async () => (await vis(page.locator('[role=alert]')).allInnerTexts()).map(clean).join(' | ');
try {
  if (ONLY.includes('A')) {
    await page.goto('/packages/105/upgrades'); await page.waitForTimeout(9000);
    const inp = panel().getByText('Upgrade products').first().locator('xpath=following::input[1]'); await inp.click(); await page.waitForTimeout(2500);
    await vis(page.getByRole('option')).filter({ hasText: 'DXB Airport to Dubai Hotel - Private Sedan' }).first().click(); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    await shot(page, 'r3-105-upgrade-filled');
    if (SAVE) { await panel().getByRole('button', { name: 'Save Upgrades' }).click(); await page.waitForTimeout(5000); out.toastUp = await toast(); }
  }
  if (ONLY.includes('B')) {
    await page.goto('/packages/105/alternates'); await page.waitForTimeout(9000);
    out.altBefore = clean(await panel().innerText()).split('Alternates\n').pop().slice(0, 800);
    await panel().getByRole('button', { name: 'Add', exact: true }).click(); await page.waitForTimeout(1500);
    const partner = vis(page.getByPlaceholder('Select partner')).last(); await partner.click(); await page.waitForTimeout(2500);
    out.partnerOptions = (await vis(page.getByRole('option')).allInnerTexts()).map(clean).slice(0, 60);
    const o = vis(page.getByRole('option')).filter({ hasText: /Creekside Heritage/ }).filter({ hasNotText: /Rove Downtown|Address Downtown/ }).first();
    if (await o.count()) { out.altPicked = clean(await o.innerText()); await o.click(); } else out.altPicked = 'none matched';
    await page.keyboard.press('Escape'); await page.waitForTimeout(800); await shot(page, 'r3-105-alternates-filled');
    if (SAVE && out.altPicked !== 'none matched') { await panel().getByRole('button', { name: 'Save Alternates' }).click(); await page.waitForTimeout(5000); out.toastAlt = await toast(); }
  }
  if (ONLY.includes('C')) {
    await page.goto('/packages/104'); await page.waitForTimeout(9000);
    await vis(page.getByRole('tab', { name: /^Policies/ })).first().click(); await page.waitForTimeout(3000);
    await vis(panel().getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
    const box = vis(page.locator('[role=dialog]')).last(); const root = (await box.count()) ? box : panel();
    out.editInputs = await vis(root.locator('input, textarea')).evaluateAll(e => e.map((x, i) => i + ':' + (x.closest('.MuiFormControl-root')?.querySelector('label')?.innerText || x.placeholder || x.getAttribute('aria-label') || x.name || x.type) + '=' + x.value.slice(0, 50)));
    out.editText = clean(await root.innerText()).slice(0, 2500); await shot(page, 'r3-104-policies-edit');
    if (SAVE && process.env.PCT_IDX) { const pi = vis(root.locator('input, textarea')).nth(Number(process.env.PCT_IDX)); out.pctBefore = await pi.inputValue(); await pi.click({ clickCount: 3 }); await pi.fill(process.env.PCT_NEW || '20'); await page.keyboard.press('Tab');
      await vis(root.getByRole('button', { name: /^Save/ })).last().click(); await page.waitForTimeout(5000); out.toastPol = await toast(); out.errors = (await vis(page.locator('.Mui-error')).allInnerTexts()).map(clean).filter(Boolean); }
  }
  // audit history
  await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
  await vis(page.getByRole('button', { name: 'Audit History' })).first().click(); await page.waitForTimeout(6000);
  const dlg = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
  for (let k = 0; k < 4; k++) { const more = vis(dlg.getByText(/^Show \d+ more$/)).first(); if (!(await more.count())) break; await more.click(); await page.waitForTimeout(800); }
  out.audit = clean(await dlg.innerText()).slice(0, 5000); await shot(page, 'r3-audit');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'r3-error'); }
fs.writeFileSync(`scratch/pkg26/r3-${ONLY}-${SAVE ? 'save' : 'look'}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 14000));
await browser.close();
