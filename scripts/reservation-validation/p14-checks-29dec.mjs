// 29 Dec (v1.0.2) checks on one reservation, like a user: Summary Edit+Save (no change), header status menu, header icon tooltips,
// bin icon on a CONFIRMED line (opens its dialog, then Cancel - nothing deleted), line (i)/copy tooltips, Audit History.
//   ID=894 TAG=N1  [LINE="Courtyard Room"]
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, TAG = 'chk', LINE = 'Courtyard Room' } = process.env;
const { browser, page, api } = await session(); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const out = { ID, TAG };
const sh = n => shot(page, `../29dec/shots/${TAG}-${n}`);
const main = () => vis(page.locator('main')).last();
const tip = async () => clean(await vis(page.locator('[role=tooltip]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
const REF = String(ID).padStart(6, '0');
// the active booking = the visible 6-digit ref in the page header (other records may sit open as hidden workspace tabs)
const shownRef = () => page.evaluate(() => { const e = [...document.querySelectorAll('main *')].find(x => /^\d{6}$/.test(x.textContent.trim()) && x.children.length === 0 && x.getBoundingClientRect().top > 90 && x.getBoundingClientRect().top < 220 && x.offsetParent); return e ? e.textContent.trim() : null; });
const guard = async k => { const r = await shownRef(); if (r !== REF) throw Error('WRONG BOOKING on screen: ' + r + ' (wanted ' + REF + ') - step ' + k + ' skipped'); };
const step = async (k, fn) => { try { await guard(k); await fn(); await guard(k + ' end'); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0].slice(0, 200); await sh('err-' + k); await page.keyboard.press('Escape').catch(() => {}); } };
const open = async () => { await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(4000); };
await open();
if (!process.env.SKIP?.includes('summary')) await step('summary', async () => {
  out.summary = clean(await main().innerText()).split('Feedback').pop().slice(0, 1500); await sh('summary');
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(2500);
  out.editInputs = await vis(main().locator('input, textarea')).evaluateAll(e => e.map(x => (x.placeholder || x.getAttribute('aria-label') || '?') + '=' + x.value + (x.disabled ? ' [disabled]' : '')));
  out.editButtons = await vis(main().locator('button')).evaluateAll(e => e.map(b => b.innerText.trim()).filter(Boolean)).then(a => a.slice(-12));
  await sh('summary-edit');
  const n0 = api.length;
  await vis(page.getByRole('button', { name: /^(Save|Save changes)$/ })).last().click(); await page.waitForTimeout(5000);
  out.editErrors = (await vis(page.locator('.Mui-error, .MuiFormHelperText-root')).allInnerTexts()).map(clean).filter(t => t && t !== '\u200b');
  out.editToast = clean(await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  out.editSave = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.req.slice(0, 700)} => ${c.res.slice(0, 300)}`);
  await sh('summary-after-save');
  if (await vis(page.getByRole('button', { name: 'Cancel', exact: true })).count()) { await vis(page.getByRole('button', { name: 'Cancel', exact: true })).last().click(); await page.waitForTimeout(1500); }
});
await open();
await step('statusMenu', async () => {
  const chip = vis(page.getByText(/^(Confirmed|Pending|On Request|Cancelled)$/)).first();
  await chip.click({ timeout: 15000 }); await page.waitForTimeout(1500);
  out.statusMenu = (await vis(page.getByRole('menuitem').or(page.getByRole('option'))).allInnerTexts()).map(clean);
  await sh('status-menu'); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
});
if (!process.env.SKIP?.includes('icons')) await step('headerIcons', async () => {
  const hs = await page.evaluate(() => { const docs = [...document.querySelectorAll('main button')].find(b => /Documents/.test(b.innerText)); if (!docs) return []; const y = docs.getBoundingClientRect().top + 10;
    return [...document.querySelectorAll('main button')].filter(b => !b.innerText.trim()).map(b => b.getBoundingClientRect()).filter(r => Math.abs(r.top + r.height / 2 - y - 5) < 25 && r.width < 50).map(r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })); });
  out.headerIcons = [];
  for (const h of hs) { await page.mouse.move(h.x, h.y); await page.waitForTimeout(1000); const b = await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y)?.closest('button'); return e ? (e.getAttribute('aria-label') || e.title || '') : ''; }, h); out.headerIcons.push(`${b} :: ${await tip()}`); await page.mouse.move(5, 1300); await page.waitForTimeout(300); }
});
await step('lineIcons', async () => {
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3500);
  const row = vis(page.locator('tr')).filter({ hasText: new RegExp(LINE) }).first();
  out.lineRow = clean(await row.innerText()).replace(/\n/g, ' | ');
  const btns = row.locator('button'); const n = await btns.count(); out.lineIcons = [];
  for (let i = 0; i < n; i++) { const b = btns.nth(i); if (!(await b.isVisible())) continue; await b.hover(); await page.waitForTimeout(900);
    out.lineIcons.push(`${i} ${(await b.getAttribute('aria-label')) || (await b.innerText()).trim()}${(await b.isDisabled()) ? ' [disabled]' : ''} :: ${await tip()}`); }
  await page.mouse.move(5, 1300); await sh('itinerary');
  // bin icon on the confirmed line: open, read, CANCEL
  const bin = row.locator('button[aria-label*="elete" i], button[aria-label*="emove" i], button:has(svg[data-testid*="Delete"])').first();
  if (await bin.count()) {
    out.binDisabled = await bin.isDisabled();
    if (!out.binDisabled) { await bin.click(); await page.waitForTimeout(2000);
      const d = vis(page.locator('[role=dialog], .MuiPopover-paper')).last(); out.binDialog = clean(await d.innerText().catch(() => '')).slice(0, 1200); out.binDialogButtons = await d.locator('button').allInnerTexts().catch(() => []);
      await sh('bin-dialog');
      const c = vis(d.getByRole('button', { name: /^(Cancel|No|Close|Keep)/i })).first(); if (await c.count()) await c.click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(1500); }
  } else out.bin = 'no bin button found by label';
  // expand the line
  await row.locator('td').first().click(); await page.waitForTimeout(2500); out.lineOpen = clean(await main().innerText()).split(LINE).slice(1).join(LINE).slice(0, 1800); await sh('line-open');
});
await open();
if (!process.env.SKIP?.includes('audit')) await step('audit', async () => {
  const hist = vis(page.getByRole('button', { name: /Audit History|History/i })).last();
  if (await hist.count()) await hist.click(); else { await vis(page.locator('main button:has(svg[data-testid*="History"])')).first().click(); }
  await page.waitForTimeout(5000);
  const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last(); out.audit = clean(await d.innerText().catch(() => '')).slice(0, 6000);
  await sh('audit');
});
out.writes = api.map(c => `${c.m} ${c.url} ${c.status}`);
fs.writeFileSync(`scratch/res29/p14-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 14000));
await browser.close();
