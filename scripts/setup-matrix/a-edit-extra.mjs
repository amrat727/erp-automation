// WRITE (own supplier 603): Configuration > Edit > set the Mandatory box of one extras row (ADDON regex) to MAND=1|0 > Save.  CLEAR=1: remove all extras rows + the 4 addons links.
import { session, shot, clean, toast } from './lib.mjs';
const E = process.env; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1500 });
const out = {}; const bodies = []; page.on('request', q => { if (['POST', 'PUT'].includes(q.method()) && /suppliers\/603/.test(q.url())) bodies.push(q.url().replace(/^.*\/suppliers/, '/suppliers') + ' ' + (q.postData() || '').slice(0, 1500)); });
try {
  await page.goto('/suppliers/603/overview'); await page.waitForTimeout(9000); await vis(page.getByRole('tab', { name: 'Configuration' })).last().click(); await page.waitForTimeout(6000);
  const m = vis(page.locator('main')).last(); await vis(m.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
  const rows = vis(m.locator('xpath=(.//*[normalize-space(text())="Mand."])[last()]/ancestor::table[1]/tbody/tr'));
  if (E.CLEAR) { for (let i = (await rows.count()) - 1; i >= 0; i--) { await rows.nth(i).getByRole('button', { name: 'Remove row' }).click(); await page.waitForTimeout(500); const d = vis(page.getByRole('dialog')); if (await d.count()) { await vis(d.last().getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); await page.waitForTimeout(500); } }
    const chips = vis(m.locator('xpath=.//*[normalize-space(text())="Available addons"]/following::div[contains(@class,"MuiAutocomplete-root")][1]//*[contains(@class,"MuiChip-deleteIcon")]'));
    for (let k = 0; k < 8; k++) { const ac = vis(m.locator('xpath=.//*[normalize-space(text())="Available addons"]/following::div[contains(@class,"MuiAutocomplete-root")][1]')).first(); await ac.locator('input').click(); await page.waitForTimeout(400); if (!(await chips.count())) break; await chips.first().click(); await page.waitForTimeout(400); } await page.keyboard.press('Escape');
  } else {
    const n = await rows.count(); for (let i = 0; i < n; i++) { const r = rows.nth(i); const a = await r.getByPlaceholder('Pick').inputValue().catch(() => ''); if (new RegExp(E.ADDON).test(a)) { const cb = r.locator('input[type=checkbox]').first(); out.before = await cb.isChecked(); if (out.before !== (E.MAND === '1')) await cb.click({ force: true }); out.after = await cb.isChecked(); out.row = a; } }
  }
  await shot(page, 'A-edit-extra-' + (E.CLEAR ? 'clear' : E.MAND), false);
  api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(6000);
  out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`); out.bodies = bodies;
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'A-edit-extra-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 4000)); await browser.close();
