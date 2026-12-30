// 30 Dec READ-ONLY: how does search work on the v1.0.2 Reservations list? (header click / icons / Ctrl K), Columns menu, Amendments.
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, tip, log, api } = await start(1500, 1000);
const out = {}; const save = () => fs.writeFileSync('scratch/res29/p16-list-explore.json', JSON.stringify(out, null, 1));
const step = async (k, fn) => { try { await fn(); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0].slice(0, 250); await sh('list-err-' + k, false); await page.keyboard.press('Escape').catch(() => {}); } save(); };
const goList = async () => { await page.goto('/reservations'); await vis(page.getByRole('button', { name: /Add Reservation/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(4000); };
const rows = async (n = 5) => (await vis(page.locator('main tbody tr')).allInnerTexts()).slice(0, n).map(t => t.replace(/\s+/g, ' ').slice(0, 160));
await goList();
await step('headerIcons', async () => {
  // hover each header icon for a tooltip
  const ths = vis(page.locator('main thead th')); out.headerIconTips = [];
  for (let i = 0; i < await ths.count(); i++) { const th = ths.nth(i); const svg = th.locator('svg').last(); if (!(await svg.count())) continue; await svg.hover().catch(() => {}); await page.waitForTimeout(900); out.headerIconTips.push(`${clean(await th.innerText())} :: ${await tip()}`); await page.mouse.move(3, 990); await page.waitForTimeout(300); }
  out.thHtml = await vis(page.locator('main thead th')).first().evaluate(x => x.outerHTML.replace(/<path[^>]*>/g, '').replace(/ class="[^"]*"/g, '').slice(0, 2500));
});
await step('headerClick', async () => {
  const before = await vis(page.locator('input')).count();
  const th = vis(page.locator('main thead th')).first(); const svg = th.locator('svg').last(); await svg.click(); await page.waitForTimeout(1500);
  out.afterIconClick = { inputs: await vis(page.locator('input')).evaluateAll(e => e.map(x => `${x.placeholder}|${x.getAttribute('aria-label')}`)), popup: clean(await vis(page.locator('[role=dialog],[role=menu],.MuiPopover-paper,.MuiPopper-root')).last().innerText().catch(() => '')) };
  await sh('list-ref-icon-click', false);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  const bb = await th.boundingBox(); await page.mouse.click(bb.x + 15, bb.y + bb.height / 2); await page.waitForTimeout(1500);
  out.afterThClick = { inputs: await vis(page.locator('input')).evaluateAll(e => e.map(x => `${x.placeholder}|${x.getAttribute('aria-label')}`)), popup: clean(await vis(page.locator('[role=dialog],[role=menu],.MuiPopover-paper,.MuiPopper-root')).last().innerText().catch(() => '')), rows: await rows(3) };
  await sh('list-ref-th-click', false); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
});
await step('ctrlK', async () => {
  await page.locator('header, body').first().click({ position: { x: 200, y: 25 } }).catch(() => {});
  await vis(page.getByText('Search', { exact: true })).first().click(); await page.waitForTimeout(1500);
  out.ctrlK = { inputs: await vis(page.locator('input')).evaluateAll(e => e.map(x => `${x.placeholder}|${x.getAttribute('aria-label')}`)), popup: clean(await vis(page.locator('[role=dialog],.MuiPopover-paper,.MuiPopper-root')).last().innerText().catch(() => '')).slice(0, 800) };
  await sh('list-ctrlk', false); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
});
await step('columns', async () => {
  await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(1500);
  const p = vis(page.locator('[role=menu],.MuiPopover-paper,.MuiPopper-root,[role=dialog]')).last();
  out.columnsMenu = clean(await p.innerText()); out.columnsItems = await p.locator('input[type=checkbox], [role=menuitemcheckbox], [role=switch], li, label').evaluateAll(e => e.map(x => `${x.tagName}:${(x.innerText || x.getAttribute('aria-label') || x.name || '').replace(/\s+/g, ' ').trim()}|checked=${x.checked ?? x.getAttribute('aria-checked')}|disabled=${x.disabled ?? x.getAttribute('aria-disabled')}`));
  out.columnsHtml = await p.evaluate(x => x.outerHTML.replace(/<path[^>]*>/g, '').replace(/ class="[^"]*"/g, '').slice(0, 5000));
  await sh('list-columns-menu', false); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
});
await step('amendments', async () => {
  const b = vis(page.getByRole('button', { name: /Amendment/ })).first(); await b.hover(); await page.waitForTimeout(900); out.amendTip = await tip();
  await b.click(); await page.waitForTimeout(5000);
  out.amend = { url: page.url(), text: clean(await vis(page.locator('[role=dialog], .MuiDrawer-paper')).last().innerText().catch(async () => '')).slice(0, 2500) };
  if (!out.amend.text) out.amend.main = clean(await vis(page.locator('main')).last().innerText()).slice(0, 2500);
  await sh('list-amendments', false);
});
out.log = log; out.api = api.map(a => `${a.m} ${a.url} ${a.status}`); save();
console.log(JSON.stringify(out, null, 1).slice(0, 25000));
await browser.close();
