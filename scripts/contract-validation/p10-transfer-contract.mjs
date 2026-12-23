// WRITE (our own supplier 602, KAN-249 retest): Private Transfer contract 'Al Wasl Private Transfers Dubai 2027' with a route price grid (AED per vehicle).
// DXB -> Burj Khalifa 150 (checks the return auto-fills), Burj Khalifa -> DXB overridden to 175 (amber), Dubai Mall <-> Palm Jumeirah left empty.
import { session, shot, clean, toast, typeDate, rec } from './lib.mjs';
const { browser, page, api } = await session({ allowWrites: process.env.SAVE !== '0' }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last(); const out = {};
const field = l => vis(page.locator(`xpath=//main//*[normalize-space(text())="${l}"]/following::input[1]`)).first();
const L = ['DXB', 'Burj Khalifa', 'The Dubai Mall', 'Dubai Marina', 'Palm Jumeirah'];
const PRICES = { 'DXB>Burj Khalifa': 150, 'DXB>The Dubai Mall': 150, 'DXB>Dubai Marina': 190, 'DXB>Palm Jumeirah': 200, 'Burj Khalifa>The Dubai Mall': 70, 'Burj Khalifa>Dubai Marina': 120, 'Burj Khalifa>Palm Jumeirah': 130, 'The Dubai Mall>Dubai Marina': 120, 'Dubai Marina>Palm Jumeirah': 80 };
try {
  await page.goto('/suppliers/602/products'); await page.waitForTimeout(10000);
  await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: /^Private Transfer/ }).first().click(); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(page.getByRole('button', { name: /^Add\s*Contract$/ })).last().click(); await page.waitForTimeout(5000);
  await page.getByPlaceholder('Enter a contract name').fill('Al Wasl Private Transfers Dubai 2027'); await page.getByPlaceholder('Enter a short code').fill('AWPT-2027');
  const cur = page.getByPlaceholder('Choose a currency'); await cur.click(); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: /AED|UAE Dirham/ }).first().click();
  await field('Priority').fill('1');
  for (const [l, v] of [['Valid from', '01 Jan 2027'], ['Valid to', '31 Dec 2027'], ['Sell from', '23 Dec 2026'], ['Sell to', '31 Dec 2027']]) await typeDate(page, field(l), v);
  await field('Book before').fill('1');
  await vis(page.getByRole('button', { name: 'Route prices' })).first().click(); await page.waitForTimeout(2500);
  out.season = await vis(main().locator('xpath=.//*[normalize-space(text())="Season"]/following::input[1]')).first().inputValue();
  const grid = vis(main().locator('input[placeholder="—"]')); out.gridCells = await grid.count();
  const cell = (a, b) => grid.nth(a * 5 + b);
  const ix = n => L.findIndex(x => n.startsWith(x));
  for (const [k, v] of Object.entries(PRICES)) { const [a, b] = k.split('>').map(ix); await cell(a, b).fill(String(v)); await page.keyboard.press('Tab'); await page.waitForTimeout(300); }
  out.returnAutoFill = await cell(1, 0).inputValue();
  await cell(1, 0).fill('175'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
  out.returnStyle = await cell(1, 0).evaluate(e => { const s = getComputedStyle(e.closest('td') || e); return s.backgroundColor + ' / ' + getComputedStyle(e).color; });
  out.forwardAfterOverride = await cell(0, 1).inputValue(); out.mallPalm = await cell(2, 4).inputValue();
  out.tab = await vis(main().getByRole('tab')).filter({ hasText: /\// }).allInnerTexts();
  await vis(page.getByRole('button', { name: 'Add Cancellation Policy' })).last().click(); await page.waitForTimeout(1500);
  const crow = vis(main().locator('xpath=.//*[normalize-space(text())="Cancellation policy"]/following::tbody[1]/tr')).first();
  const cd = crow.getByPlaceholder('Choose a date'); await typeDate(page, cd.nth(0), '01 Jan 2027'); await typeDate(page, cd.nth(1), '31 Dec 2027');
  const cn = crow.locator('input[type=number]'); await cn.nth(0).fill('0'); await cn.nth(1).fill('1'); await cn.nth(2).fill('100');
  await page.getByPlaceholder('What the rates include').fill('Private sedan with driver, one way, meet and greet at DXB arrivals, 60 minutes free waiting at the airport, 15 minutes at hotels, water.');
  await grid.first().scrollIntoViewIfNeeded(); await shot(page, 'k249-grid-filled', false);
  if (process.env.SAVE !== '0') { api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(5000);
    out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 300)}`);
    const p = api.find(a => a.m === 'POST' && /contracts/.test(a.url) && a.status < 300); if (p) { out.id = +p.res; rec({ kind: 'contract', id: out.id, name: 'Al Wasl Private Transfers Dubai 2027' }); } }
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'k249-contract-error'); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
