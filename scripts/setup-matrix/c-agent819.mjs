// WRITE (agent 819 Horizon Global only, matrix lane; restored at the end): Overview portal access + Access tab (login on behalf, markets, allotment markets).
// env: PORTAL=on|off  ONBEHALF=add|remove  RATE="GCC|Indian Subcontinent|none"  ALLOT="...|none"  TAG
import { session, shot, clean, toast } from './lib.mjs';
const E = process.env; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1600 });
const main = () => vis(page.locator('main')).last(); const out = { TAG: E.TAG };
async function save(k) { api.length = 0; await vis(main().getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(2500);
  const d = vis(page.getByRole('dialog')); if (await d.count()) { out[k + 'Dlg'] = clean(await d.last().innerText()).slice(0, 300); await vis(d.last().getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); await page.waitForTimeout(2500); }
  for (let i = 0; i < 15; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; }
  out[k + 'Toast'] = await toast(page); out[k + 'Msgs'] = [...new Set((await vis(page.locator('.Mui-error, .MuiFormHelperText-root.Mui-error, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean))];
  out[k + 'Api'] = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`); }
const AC = 'div[contains(@class,"MuiAutocomplete-root")][1]'; const LBL = { 'Select agents': '(.//*[normalize-space(text())="Login on behalf & approvals"])[last()]/following::' + AC, 'Select markets': '(.//*[normalize-space(text())="Allotment markets"])[last()]/preceding::' + AC, 'Select allotment markets': '(.//*[normalize-space(text())="Allotment markets"])[last()]/following::' + AC };
async function setMulti(ph, want) { const root = vis(main().locator('xpath=' + LBL[ph])).first(); const i = root.locator('input').first();
  for (let n = 0; n < 8; n++) { const del = vis(root.locator('.MuiChip-deleteIcon')); if (!(await del.count())) break; await del.first().click(); await page.waitForTimeout(300); }
  for (const w of want) { await i.click(); await i.fill(w); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: new RegExp('^' + w) }).first().click(); await page.waitForTimeout(400); }
  await page.keyboard.press('Escape'); return clean(await root.innerText()); }
try {
  await page.goto('/agents/819'); await page.waitForTimeout(10000);
  if (E.PORTAL) { await vis(main().getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
    const cb = main().locator('input[aria-label="Portal access"], input[name="Portal access"]').first(); const cb2 = (await cb.count()) ? cb : vis(main().locator('xpath=.//*[normalize-space(text())="Portal access"]/following::input[@type="checkbox"][1]')).first();
    const now = await cb2.isChecked(); out.portalBefore = now; if (now !== (E.PORTAL === 'on')) await cb2.click({ force: true }); await page.waitForTimeout(500); await save('ov'); }
  if (E.ONBEHALF || E.RATE || E.ALLOT) { await page.getByRole('tab', { name: /^Access/ }).click(); await page.waitForTimeout(6000);
    await vis(main().getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
    if (E.ONBEHALF) { out.onBehalf = await setMulti('Select agents', E.ONBEHALF === 'add' ? ['Sahil Chauhan'] : []);
      const why = vis(main().getByPlaceholder('Enter the reason')).first(); if (await why.count()) await why.fill(E.ONBEHALF === 'add' ? 'Sahil works for Horizon Global during the market set-up check' : 'Market set-up check finished, access no longer needed'); }
    if (E.RATE) out.rate = await setMulti('Select markets', E.RATE === 'none' ? [] : E.RATE.split(','));
    if (E.ALLOT) out.allot = await setMulti('Select allotment markets', E.ALLOT === 'none' ? [] : E.ALLOT.split(','));
    await shot(page, 'C-819-' + (E.TAG || 'access'), false); await save('acc'); }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'C-819-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 3000)); await browser.close();
