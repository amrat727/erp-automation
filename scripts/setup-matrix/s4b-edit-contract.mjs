// WRITE (own contract): open contract CODE on supplier 603, fix prices / check-in-out / drop child band, Save. ACTION=submit|approve to change status.
import { session, shot, clean, toast } from './lib.mjs';
const E = process.env; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1400 });
const main = () => vis(page.locator('main')).last(); const out = { code: E.CODE };
const last = t => `(//main//*[normalize-space(text())="${t}"])[last()]`;
async function pickTime(label, v) { const i = vis(main().locator(`xpath=.//*[normalize-space(text())="${label}"]/following::input[@placeholder="Choose a time"][1]`)).first();
  await i.click(); await i.fill(v); await page.waitForTimeout(1000); const o = vis(page.getByRole('option')).filter({ hasText: new RegExp('^' + v) }); if (await o.count()) await o.first().click(); else { out['noopt_' + label] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 8); await page.keyboard.press('Enter'); } await page.waitForTimeout(400); }
try {
  await page.goto('/suppliers/603/products'); await page.waitForTimeout(10000);
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(main().getByText(E.CODE)).first().click(); await page.waitForTimeout(5000);
  if (E.PRICES) { const tbl = vis(main().locator(`xpath=${last('Prices')}/following::table[1]`)).first(); const pi = tbl.locator('input'); const P = E.PRICES.split(',');
    for (let i = 0; i < P.length; i++) { await pi.nth(i).click(); await page.keyboard.press('Control+a'); await page.keyboard.type(P[i]); await page.keyboard.press('Tab'); await page.waitForTimeout(200); }
    out.pricesNow = await pi.evaluateAll(e => e.map(x => x.value)); }
  if (E.TIMES) { await pickTime('Check-in time', '14:00'); await pickTime('Check-out time', '12:00'); }
  if (E.DROPCHILD) { const t = vis(main().locator(`xpath=${last('Child policy')}/following::tbody[1]`)).first();
    out.childRowText = clean(await t.innerText()).slice(0, 200); const del = vis(t.locator('button')).last(); await del.click(); await page.waitForTimeout(800);
    const d = vis(page.getByRole('dialog')); if (await d.count()) { await vis(d.last().getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); await page.waitForTimeout(800); } }
  if (E.PRICES || E.TIMES || E.DROPCHILD) { api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(2500); { const sd = vis(page.getByRole('dialog')); if (await sd.count()) { out.saveDlg = clean(await sd.last().innerText()).slice(0, 300); await vis(sd.last().getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); } } await page.waitForTimeout(5000); out.saveToast = await toast(page); out.saveApi = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`); }
  for (const act of (E.ACTION || '').split(',').filter(Boolean)) { const name = act === 'submit' ? 'Submit for approval' : 'Approve';
    api.length = 0; await vis(main().getByRole('button', { name, exact: true })).last().click(); await page.waitForTimeout(2000);
    const d = vis(page.getByRole('dialog')); if (await d.count()) { out['dlg_' + act] = clean(await d.last().innerText()).slice(0, 300); await vis(d.last().getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); }
    await page.waitForTimeout(5000); out['toast_' + act] = await toast(page); out['api_' + act] = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`); }
  await shot(page, 's4b-' + E.CODE);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 's4b-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 3000)); await browser.close();
