// 30 Dec READ-ONLY checks on booking 000894 (v1.0.2): Summary/tab/header tooltips, header status menu, share popover,
// itinerary line icons + tooltips, line status menu, bin on a confirmed line, expanded line, product detail. Nothing is saved (writes blocked).
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const ID = process.env.ID || '894'; const REF = ID.padStart(6, '0'); const SKIP = process.env.SKIP || '';
const { browser, page, vis, sh, tip, root, guard, shownRef, openRes, log } = await start();
const out = { ID }; const save = () => fs.writeFileSync(`scratch/res29/p16-booking-${ID}.json`, JSON.stringify(out, null, 1));
const R = () => root(ID);
const step = async (k, fn) => { if (SKIP.includes(k)) return; try { await guard(REF, k); await fn(); await guard(REF, k + ' end'); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0].slice(0, 250); await sh(`${ID}-err-${k}`); await page.keyboard.press('Escape').catch(() => {}); } save(); };
const away = () => page.mouse.move(3, 1390);
const hoverAll = async (loc, k) => { const n = await loc.count(); const res = [];
  for (let i = 0; i < n; i++) { const e = loc.nth(i); const bb = await e.boundingBox(); if (!bb || bb.x < 0) continue;
    const label = await e.evaluate(x => { const l = x.closest('label, h3, [data-section-row]'); return (x.getAttribute('aria-label') ? '' : '') + (x.closest('label')?.innerText || x.parentElement?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60); });
    await e.hover(); await page.waitForTimeout(900); res.push({ label, aria: await e.getAttribute('aria-label'), tooltip: await tip() }); await away(); await page.waitForTimeout(250); }
  out[k] = res; };
console.log('on screen:', await openRes(ID));
await step('summaryTips', async () => {
  await sh(`${ID}-summary`);
  await hoverAll(R().locator('#reservation-sections-' + ID + ' span[aria-label]:has(svg)'), 'summaryTips');
});
await step('headerTips', async () => {
  const hb = R().locator('button[aria-label="Copy reference"], button[title="Share"], button[aria-label="Audit History"], button[aria-label="Data Retention"], button[aria-label="Documents"], button[aria-label$="open the itinerary"], [aria-label="Open agent in a new tab"], button[aria-label^="Status:"]');
  const n = await hb.count(); out.headerTips = [];
  for (let i = 0; i < n; i++) { const b = hb.nth(i); if (!(await b.isVisible())) continue; await b.hover(); await page.waitForTimeout(1000);
    out.headerTips.push(`${(await b.getAttribute('aria-label')) || (await b.getAttribute('title'))} :: ${await tip()}`); await away(); await page.waitForTimeout(300); }
  const tabs = R().getByRole('tab'); out.tabTips = [];
  for (let i = 0; i < (await tabs.count()); i++) { const t = tabs.nth(i); await t.hover(); await page.waitForTimeout(1000); out.tabTips.push(`${clean(await t.innerText()).replace(/\n/g, ' ')} :: ${await tip()}`); await away(); await page.waitForTimeout(300); }
});
await step('statusMenu', async () => {
  const b = R().locator('button[aria-label^="Status:"]').first(); out.statusBtn = await b.getAttribute('aria-label');
  await b.click(); await page.waitForTimeout(1500);
  out.statusMenu = await vis(page.locator('[role=menu] [role=menuitem], [role=menu] li, [role=listbox] [role=option]')).evaluateAll(e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim() + (x.getAttribute('aria-disabled') === 'true' || x.classList.contains('Mui-disabled') ? ' [disabled]' : '') + (x.getAttribute('aria-selected') === 'true' || x.classList.contains('Mui-selected') ? ' [selected]' : '')));
  out.statusMenuText = clean(await vis(page.locator('[role=menu], .MuiPopover-paper, .MuiMenu-paper')).last().innerText().catch(() => ''));
  // hover items for hints
  const items = vis(page.locator('[role=menu] [role=menuitem]')); out.statusItemTips = [];
  for (let i = 0; i < (await items.count()); i++) { await items.nth(i).hover().catch(() => {}); await page.waitForTimeout(700); out.statusItemTips.push(await tip()); }
  await sh(`${ID}-status-menu`, false); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
});
await step('share', async () => {
  await R().locator('button[title="Share"]').first().click(); await page.waitForTimeout(2000);
  const d = vis(page.locator('[role=dialog], [role=menu], .MuiPopover-paper, .MuiPopper-root')).last();
  out.share = clean(await d.innerText().catch(() => '')).slice(0, 1500);
  out.shareControls = await d.locator('button, input, [role=menuitem], a').evaluateAll(e => e.map(x => (x.innerText || x.value || x.getAttribute('aria-label') || x.placeholder || '').replace(/\s+/g, ' ').trim() + (x.disabled ? ' [disabled]' : ''))).catch(() => []);
  await sh(`${ID}-share`, false);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  if (await vis(page.locator('[role=dialog]')).count()) { const c = vis(page.locator('[role=dialog]')).last().getByRole('button', { name: /^(Close|Cancel)$/i }).first(); if (await c.count()) await c.click(); }
});
await step('itinerary', async () => {
  await R().getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(5000);
  await sh(`${ID}-itinerary`);
  out.itinHeaders = await R().locator('thead th').evaluateAll(e => e.map(x => x.innerText.trim()));
  const hdrTips = R().locator('thead th span[aria-label], thead th [aria-label]:has(svg)'); out.itinHeaderTips = [];
  for (let i = 0; i < (await hdrTips.count()); i++) { const e = hdrTips.nth(i); if (!(await e.isVisible())) continue; await e.hover(); await page.waitForTimeout(800); out.itinHeaderTips.push(`${await e.getAttribute('aria-label')} :: ${await tip()}`); await away(); }
  out.lines = [];
  const rows = R().locator('tbody tr').filter({ has: page.locator('button[aria-label="Open this line\'s voucher"]') });
  for (let i = 0; i < (await rows.count()); i++) { const row = rows.nth(i); const L = { text: clean(await row.innerText()).replace(/\n/g, ' | ') };
    L.ariaThings = await row.locator('[aria-label]').evaluateAll(e => e.map(x => `${x.tagName.toLowerCase()}${x.disabled ? '[disabled]' : ''}${x.getAttribute('aria-disabled') === 'true' ? '[aria-disabled]' : ''}: ${x.getAttribute('aria-label')}`).filter(s => !/: $/.test(s)));
    L.inputs = await row.locator('input').evaluateAll(e => e.map(x => `${x.getAttribute('aria-label')}=${x.value} disabled=${x.disabled} readOnly=${x.readOnly}`));
    L.tips = [];
    const hov = row.locator('button, span[aria-label], span[role=button], svg[aria-label]');
    for (let j = 0; j < (await hov.count()); j++) { const e = hov.nth(j); if (!(await e.isVisible())) continue; const bb = await e.boundingBox(); if (!bb) continue; await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(900);
      L.tips.push(`${await e.evaluate(x => x.tagName.toLowerCase())} ${(await e.getAttribute('aria-label')) || clean(await e.innerText())} :: ${await tip()}`); await away(); await page.waitForTimeout(200); }
    out.lines.push(L); save(); }
  // try to focus Sell on the first confirmed line and press a digit: does the field accept input? (writes blocked; then Escape)
  const sell = rows.first().locator('input[aria-label="Sell"]');
  if (await sell.count()) { const before = await sell.inputValue(); await sell.click(); await page.waitForTimeout(500); await page.keyboard.press('End'); await page.keyboard.type('9'); await page.waitForTimeout(600);
    out.sellTyped = { before, after: await sell.inputValue() }; await sh(`${ID}-sell-typed`, false); await page.keyboard.press('Escape'); await page.waitForTimeout(800); out.sellTyped.afterEsc = await sell.inputValue();
    if (out.sellTyped.afterEsc !== before) { await page.keyboard.press('Control+a'); await page.keyboard.type(before); await page.keyboard.press('Escape'); }
    await away(); await page.mouse.click(3, 1390); await page.waitForTimeout(1500); out.sellTyped.final = await sell.inputValue(); out.sellTyped.blocked = log.slice(); }
});
await step('lineStatusMenu', async () => {
  const rows = R().locator('tbody tr').filter({ has: page.locator('button[aria-label="Open this line\'s voucher"]') });
  await rows.first().locator('button[aria-label^="Status:"]').click(); await page.waitForTimeout(1500);
  out.lineStatusMenu = await vis(page.locator('[role=menu] [role=menuitem], [role=menu] li')).evaluateAll(e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim() + (x.getAttribute('aria-disabled') === 'true' || x.classList.contains('Mui-disabled') ? ' [disabled]' : '')));
  await sh(`${ID}-line-status-menu`, false); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
});
await step('productDetail', async () => {
  const rows = R().locator('tbody tr').filter({ has: page.locator('button[aria-label="Open this line\'s voucher"]') });
  await rows.first().locator('button[aria-label^="Product detail"]').click(); await page.waitForTimeout(3000);
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper, .MuiPopover-paper')).last(); out.productDetail = clean(await d.innerText().catch(() => '')).slice(0, 2500);
  await sh(`${ID}-product-detail`, false);
  await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
});
await step('expand', async () => {
  const rows = R().locator('tbody tr').filter({ has: page.locator('button[aria-label="Open this line\'s voucher"]') });
  for (let i = 0; i < (await rows.count()); i++) { const b = rows.nth(i).locator('button[aria-label="Edit details"]'); if (!(await b.count())) continue;
    await b.click(); await page.waitForTimeout(3000);
    const det = rows.nth(i).locator('xpath=following-sibling::tr[1]'); out['expand' + i] = clean(await det.innerText().catch(() => '')).slice(0, 3000);
    out['expandInputs' + i] = await det.locator('input, textarea').evaluateAll(e => e.map(x => `${x.getAttribute('aria-label') || x.placeholder || x.name}=${x.value}${x.disabled ? ' [disabled]' : ''}${x.readOnly ? ' [ro]' : ''}`)).catch(() => []);
    const tips = det.locator('span[aria-label]:has(svg)'); out['expandTips' + i] = [];
    for (let j = 0; j < (await tips.count()); j++) { const e = tips.nth(j); if (!(await e.isVisible())) continue; await e.hover(); await page.waitForTimeout(800); out['expandTips' + i].push(`${clean(await e.evaluate(x => x.closest('label')?.innerText || x.parentElement.innerText))} :: ${await tip()}`); await away(); }
    await sh(`${ID}-line${i}-expanded`);
    out['expandButtons' + i] = await det.locator('button').evaluateAll(e => e.map(x => (x.innerText.trim() || x.getAttribute('aria-label') || '') + (x.disabled ? ' [disabled]' : '')).filter(Boolean)).catch(() => []);
    await b.click().catch(() => {}); await page.waitForTimeout(1500); save(); }
});
out.blockedWrites = log; out.endRef = await shownRef(); save();
console.log(JSON.stringify(out, null, 1).slice(0, 30000));
await browser.close();
