// WRITE (our own supplier): Overview > Edit > click a Status button > Save. STATUS=Approved|On hold|Blocked. Records dialogs, messages, API.
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 602, ST = process.env.STATUS || 'Approved';
const { browser, page, api } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const out = { status: ST };
try {
  await page.goto(`/suppliers/${ID}/overview`); await page.waitForTimeout(9000);
  out.before = clean(await page.locator('main').last().innerText()).split('\n').slice(0, 8).join(' | ');
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
  await vis(main().getByRole('button', { name: ST, exact: true })).first().click(); await page.waitForTimeout(1500);
  out.dialogAfterClick = clean(await vis(page.locator('[role=dialog]')).last().innerText().catch(() => ''));
  await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(2500);
  const dlg = vis(page.locator('[role=dialog]')).last(); if (await dlg.count()) { out.dialog = clean(await dlg.innerText()); await shot(page, `p7-${ST.replace(/\W/g, '')}-dialog`, false);
    const yes = vis(dlg.getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last(); if (process.env.CONFIRM !== '0') { out.pressed = await yes.innerText(); await yes.click(); await page.waitForTimeout(3000); } }
  for (let i = 0; i < 15; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; }
  out.toast = await toast(page); out.msgs = [...new Set((await vis(page.locator('.Mui-error, [role=alert], .MuiAlert-message')).allInnerTexts()).map(clean).filter(Boolean))];
  await page.waitForTimeout(2500); out.after = clean(await page.locator('main').last().innerText()).split('\n').slice(0, 8).join(' | '); await shot(page, `p7-${ST.replace(/\W/g, '')}-after`, false);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p7-error'); }
out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 250)}`);
fs.writeFileSync(`scratch/sup23/p7-${ST.replace(/\W/g, '')}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await browser.close();
