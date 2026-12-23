// Package 105: add a room upgrade + meal upgrade (Save Upgrades), an alternate hotel (Save Alternates).
// Package 104: Edit > change Book Before 7 -> 10 days and Pax max 6 -> 5, Save Changes; read Audit History.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = { saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 400)}`); });
const main = () => vis(page.locator('main')).last();
const pickIn = async (input, re) => { await input.click(); await page.waitForTimeout(1500); const opts = (await vis(page.getByRole('option')).allInnerTexts()).map(clean); const o = vis(page.getByRole('option')).filter({ hasText: re }).first(); if (await o.count()) await o.click(); await page.keyboard.press('Escape'); await page.waitForTimeout(500); return opts; };
try {
  await page.goto('/packages/105/upgrades'); await page.waitForTimeout(9000);
  const acc = main().getByText('Upgrade rooms', { exact: true }).first().locator('xpath=following::input[1]');
  out.roomUpgradeOptions = await pickIn(acc, /Burj Khalifa View/);
  const meal = main().getByText('Meal plan upgrades', { exact: true }).first().locator('xpath=following::input[1]');
  out.mealUpgradeOptions = await pickIn(meal, /Bed & breakfast/);
  const tr = main().getByText('Upgrade services').first().locator('xpath=following::input[1]');
  out.transferUpgradeOptions = await pickIn(tr, /Private Sedan/);
  await shot(page, 'p6-105-upgrades-filled');
  await main().getByRole('button', { name: 'Save Upgrades' }).click(); await page.waitForTimeout(4000);
  out.toastUp = (await vis(page.locator('[role=alert]')).allInnerTexts()).map(clean).join(' | ');
  await page.goto('/packages/105/alternates'); await page.waitForTimeout(9000);
  await main().getByRole('button', { name: 'Add', exact: true }).click(); await page.waitForTimeout(1500);
  out.altFields = await main().locator('input').filter({ visible: true }).evaluateAll(e => e.map(x => x.placeholder + '=' + x.value).filter(s => !/^=|Inactive|Active/.test(s)));
  const partner = vis(page.getByPlaceholder('Select partner')).last(); out.partnerOptions = await pickIn(partner, /Address Downtown/);
  await shot(page, 'p6-105-alternates-filled');
  await main().getByRole('button', { name: 'Save Alternates' }).click(); await page.waitForTimeout(4000);
  out.toastAlt = (await vis(page.locator('[role=alert]')).allInnerTexts()).map(clean).join(' | ');
  // edit 104
  await page.goto('/packages/104'); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(3000);
  const d = vis(page.locator('[role=dialog], main')).last();
  await d.getByLabel('Book Before (days)', { exact: true }).fill('10'); await d.getByLabel('Pax max', { exact: true }).fill('5');
  out.editHasBasePrice = await d.getByLabel(/^Base price/).count();
  await shot(page, 'p6-104-edit');
  await d.getByRole('button', { name: 'Save Changes' }).click(); await page.waitForTimeout(5000);
  out.errorsEdit = (await vis(page.locator('.Mui-error')).allInnerTexts()).map(clean).filter(Boolean);
  const t = clean(await main().innerText()); out.overviewAfter = t.slice(t.indexOf('Basic details\nPackage type'), t.indexOf('Basic details\nPackage type') + 600);
  // audit history from the list
  await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
  await vis(page.getByRole('button', { name: 'Audit History' })).first().click(); await page.waitForTimeout(5000);
  out.audit = clean(await vis(page.locator('[role=dialog], .MuiDrawer-paper')).last().innerText()).slice(0, 2500); await shot(page, 'p6-audit');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p6-error'); }
fs.writeFileSync('scratch/pkg23/p6.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 9000));
await browser.close();
