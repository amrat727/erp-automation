// WRITE (own agent 807): Access > Edit > "Can sign in as this agent" add/remove Sahil Chauhan (ACTION=add|remove) > Save.
import { session, shot, clean, toast } from './lib.mjs';
const ACT = process.env.ACTION || 'add'; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1500 });
const out = { ACT };
try {
  await page.goto('/agents/807'); await page.waitForTimeout(10000);
  await page.getByRole('tab', { name: /^Access/ }).click(); await page.waitForTimeout(6000);
  const main = vis(page.locator('main')).last(); await main.getByRole('button', { name: /^Edit$/ }).first().click(); await page.waitForTimeout(2500);
  const inp = vis(main.getByPlaceholder('Select agents')).first(); const box = inp.locator('xpath=ancestor::div[contains(@class,"MuiAutocomplete-root")][1]');
  if (ACT === 'add') { await inp.click(); await inp.fill('Sahil'); await page.waitForTimeout(2000); out.opts = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 8); await vis(page.getByRole('option')).filter({ hasText: /Sahil/ }).first().click(); await page.keyboard.press('Escape'); }
  else { const chip = vis(main.locator('.MuiChip-root').filter({ hasText: /^Sahil Chauhan \(Sahil\)$/ })).first(); out.chipBefore = await chip.count(); await chip.locator('svg').last().click(); await page.waitForTimeout(1500); out.chipAfter = await vis(main.locator('.MuiChip-root').filter({ hasText: /^Sahil Chauhan \(Sahil\)$/ })).count(); }
  await page.waitForTimeout(800);
  const r = vis(main.getByPlaceholder('Enter the reason')).first(); if (await r.count()) await r.fill(ACT === 'add' ? 'Pricing check 27 Dec: Sahil works as Arabian Gulf Holidays to test price rule and markups' : 'Pricing check finished 27 Dec, access removed');
  out.now = clean(await box.innerText({ timeout: 3000 }).catch(() => ''));
  out.after = clean(await vis(main.locator('xpath=(.//*[normalize-space(text())="Login on behalf & approvals"])[last()]/ancestor::div[contains(@class,"MuiPaper") or contains(@class,"MuiCard")][1]')).first().innerText()).slice(0, 600);
  api.length = 0; await main.getByRole('button', { name: /^Save/ }).first().click(); await page.waitForTimeout(6000); out.toast = await toast(page);
  out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`);
  await shot(page, 'P-807-obo-' + ACT);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'P-807-obo-error'); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
