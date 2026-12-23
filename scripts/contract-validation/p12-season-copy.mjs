// WRITE (our own contract 234 on supplier 602, KAN-249 retest): Route prices > Edit Season 'Contract period' to 01 Jan-31 May 2027,
// Add Season 'Summer' 01 Jun-31 Dec 2027, Copy grid from 'Contract period', DXB -> Burj Khalifa 120 in Summer, Save (back to Draft).
import { session, shot, clean, toast, typeDate } from './lib.mjs';
const SAVE = process.env.SAVE !== '0';
const { browser, page, api } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = {};
const red = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 2 && e.innerText.length < 250).map(e => e.innerText.trim()));
const panel = () => vis(main().locator('xpath=.//*[normalize-space(text())="From"]/ancestor::*[.//button[normalize-space(.)="Cancel"]][1]')).last();
try {
  await page.goto('/suppliers/602/products'); await page.waitForTimeout(10000);
  await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: /^Private Transfer/ }).first().click(); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(main().getByText('Al Wasl Private Transfers Dubai 2027', { exact: true })).first().click(); await page.waitForTimeout(7000);
  out.headerWarn = await vis(page.locator('[aria-label*="arn" i], [title*="arn" i]')).evaluateAll(e => e.map(x => x.getAttribute('aria-label') || x.title)).catch(() => []);
  // 1. shorten the existing season
  await vis(page.getByRole('button', { name: 'Edit Season' })).first().click(); await page.waitForTimeout(1500);
  let p = panel(); out.editPanel = clean(await p.innerText()); let d = p.getByPlaceholder('Choose a date');
  await typeDate(page, d.nth(1), '31 May 2027'); await page.waitForTimeout(600); out.editRed = await red();
  out.editButtons = await vis(p.getByRole('button')).allInnerTexts(); await vis(p.getByRole('button', { name: /^(Save|Update|Apply|Done)$/ })).first().click(); await page.waitForTimeout(1500);
  out.season1 = await vis(main().locator('xpath=.//*[normalize-space(text())="Season"]/following::input[1]')).first().inputValue();
  // 2. add Summer
  await vis(page.getByRole('button', { name: 'Add Season' })).first().click(); await page.waitForTimeout(1500);
  p = panel(); await p.getByPlaceholder('e.g. Peak, Summer').fill('Summer'); d = p.getByPlaceholder('Choose a date');
  await typeDate(page, d.nth(0), '01 Jun 2027'); await typeDate(page, d.nth(1), '31 Dec 2027'); await page.waitForTimeout(600); out.addRed = await red();
  await vis(p.getByRole('button', { name: 'Add', exact: true })).first().click(); await page.waitForTimeout(2000);
  out.season2 = await vis(main().locator('xpath=.//*[normalize-space(text())="Season"]/following::input[1]')).first().inputValue();
  const grid = vis(main().locator('input[placeholder="—"]')); out.emptyBeforeCopy = (await grid.evaluateAll(e => e.map(x => x.value))).filter(Boolean).length;
  // 3. copy grid
  const cp = vis(main().locator('input[placeholder*="season to copy" i], input[aria-label*="copy" i]')).first(); out.copyPh = await cp.getAttribute('placeholder');
  await cp.click(); await page.waitForTimeout(1000); out.copyOptions = await vis(page.getByRole('option')).allInnerTexts(); await vis(page.getByRole('option')).first().click(); await page.waitForTimeout(600);
  await vis(main().getByRole('button', { name: 'Copy', exact: true })).first().click(); await page.waitForTimeout(1500);
  const dl = vis(page.locator('[role=dialog]')).last(); if (await dl.count()) { out.copyDialog = clean(await dl.innerText()); await vis(dl.getByRole('button')).filter({ hasNotText: /^(Cancel|Close)$/ }).last().click(); await page.waitForTimeout(1500); }
  out.afterCopy = (await grid.evaluateAll(e => e.map(x => x.value))).filter(Boolean).length;
  await grid.nth(1).fill('120'); await page.keyboard.press('Tab'); await page.waitForTimeout(500); out.summerReturn = await grid.nth(5).inputValue();
  await grid.first().scrollIntoViewIfNeeded(); await shot(page, 'k249-summer-grid', false);
  if (SAVE) { api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(2500);
    const d2 = vis(page.locator('[role=dialog]')).last(); if (await d2.count()) { out.saveDialog = clean(await d2.innerText()); await vis(d2.getByRole('button')).filter({ hasNotText: /^(Cancel|Close)$/ }).last().click(); await page.waitForTimeout(5000); }
    out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 300)}`); out.saveRed = await red(); }
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, 'k249-season-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 4000)); await browser.close();
