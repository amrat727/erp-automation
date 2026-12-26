// WRITE (own agent 807): Agent > Access > Edit > Markets + Allotment markets = MARKET (or empty with MARKET=none) > Save.
import { session, shot, clean, toast } from './lib.mjs';
const MK = process.env.MARKET || 'Indian Subcontinent'; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: process.env.PROBE !== '1' }); await page.setViewportSize({ width: 1500, height: 1500 });
const out = { MK };
try {
  await page.goto('/agents/807'); await page.waitForTimeout(10000);
  await page.getByRole('tab', { name: /^Access/ }).click(); await page.waitForTimeout(6000);
  const main = vis(page.locator('main')).last();
  await main.getByRole('button', { name: /^Edit$/ }).first().click(); await page.waitForTimeout(2500);
  for (const lab of ['Markets', 'Allotment markets']) {
    const inp = vis(main.locator(`xpath=(.//*[normalize-space(text())="${lab}"])[last()]/following::input[1]`)).first();
    out['ph_' + lab] = await inp.getAttribute('placeholder');
    const box = inp.locator('xpath=ancestor::div[contains(@class,"MuiAutocomplete-root")][1]');
    if (MK === 'none') { const chips = box.locator('.MuiChip-root'); for (let i = await chips.count() - 1; i >= 0; i--) await chips.nth(i).locator('svg').last().click(); }
    else { await inp.click(); await page.waitForTimeout(1200); out['opts_' + lab] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 10);
      await vis(page.getByRole('option')).filter({ hasText: new RegExp('^' + MK + '$') }).first().click(); await page.waitForTimeout(500); await page.keyboard.press('Escape'); }
    out['now_' + lab] = clean(await box.innerText().catch(() => ''));
  }
  await shot(page, 'P-807-access-edit-' + MK.replace(/\W+/g, ''), true);
  if (process.env.PROBE !== '1') { api.length = 0; await main.getByRole('button', { name: /^Save/ }).first().click(); await page.waitForTimeout(6000); out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.req.match(/"(markets|allotmentMarkets)":\[[^\]]*\]/g)} ${a.res.slice(0, 150)}`); }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'P-807-access-error'); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
