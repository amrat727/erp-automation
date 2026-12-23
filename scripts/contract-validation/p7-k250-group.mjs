// KAN-250 retest (WRITE, our own hotel Bastakiya 547): contract 'Bastakiya Courtyard Hotel 2026-27 Net' > Group rates:
// Group from 5 rooms, Copy Normal Rates, Winter season (06 Jan-15 Apr 2027) group cost = normal - 15 %, Save (back to Draft). Approve with p3-style step after.
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const { browser, page, api } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = {};
try {
  await page.goto('/suppliers/547/products'); await page.waitForTimeout(10000);
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(main().getByText('Bastakiya Courtyard Hotel 2026-27 Net', { exact: true })).first().click(); await page.waitForTimeout(7000);
  await vis(page.getByRole('button', { name: /Copy Normal Rates/ })).last().click(); await page.waitForTimeout(3000);
  const dlg = vis(page.locator('[role=dialog]')).last(); if (await dlg.count()) { out.copyDialog = clean(await dlg.innerText()); await vis(dlg.getByRole('button')).filter({ hasNotText: /^(Cancel|Close)$/ }).last().click(); await page.waitForTimeout(2500); }
  await vis(main().locator('xpath=.//*[normalize-space(text())="Group from (rooms)"]/following::input[1]')).first().fill('5');
  const gr = vis(main().locator('xpath=.//*[normalize-space(text())="Group from (rooms)"]/following::table[1]//tbody/tr')); out.groupRows = await gr.count(); out.changed = [];
  for (let k = 0; k < out.groupRows; k++) { const r = gr.nth(k); const v = await r.locator('input').evaluateAll(e => e.map(x => x.value));
    if (v[0] !== '06 Jan 2027') continue; const cost = r.locator('input[type=number]').first(); const was = +(await cost.inputValue()); const now = Math.round(was * 0.85); await cost.fill(String(now)); out.changed.push(`${v[2]} ${v[3]}: ${was} -> ${now}`); }
  await vis(main().locator('xpath=.//*[normalize-space(text())="Group from (rooms)"]')).first().scrollIntoViewIfNeeded(); await shot(page, 'k250-group-filled', false);
  api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(2500);
  const d2 = vis(page.locator('[role=dialog]')).last(); if (await d2.count()) { out.saveDialog = clean(await d2.innerText()); await vis(d2.getByRole('button')).filter({ hasNotText: /^(Cancel|Close)$/ }).last().click(); await page.waitForTimeout(5000); }
  out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 300)}`);
  out.msgs = await page.evaluate(() => [...document.querySelectorAll('main *, [role=alert] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 2 && e.innerText.length < 250).map(e => e.innerText.trim()));
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'k250-error'); }
fs.writeFileSync('scratch/con23/k250.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 3500));
await browser.close();
