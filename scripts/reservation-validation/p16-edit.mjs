// 30 Dec READ-ONLY: (a) 000894 itinerary line 2 expanded tooltips + Accounting badge / Re-price All / grid button tooltips;
// (b) Summary Edit form on 000894 and on old 000828 (Pax range* ?) -> read labels, required marks, tooltips -> Cancel. Nothing saved (writes blocked).
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, tip, root, guard, shownRef, openRes, log } = await start();
const out = {}; const save = () => fs.writeFileSync('scratch/res29/p16-edit.json', JSON.stringify(out, null, 1));
const away = () => page.mouse.move(3, 1390);
let REF = '';
const step = async (k, fn) => { try { await guard(REF, k); await fn(); await guard(REF, k + ' end'); } catch (e) { out['ERR_' + k] = String(e).split('\n')[0].slice(0, 250); await sh(`edit-err-${k}`, false); await page.keyboard.press('Escape').catch(() => {}); } save(); };
const hoverTips = async (loc) => { const res = []; for (let j = 0; j < await loc.count(); j++) { const e = loc.nth(j); if (!(await e.isVisible())) continue; const bb = await e.boundingBox(); if (!bb || bb.x < 0) continue; await e.hover(); await page.waitForTimeout(900);
  res.push(`${clean(await e.evaluate(x => (x.closest('label')?.innerText || x.parentElement.innerText || '')).catch(() => '')).replace(/\n/g, ' ').slice(0, 50)} :: ${await tip()}`); await away(); await page.waitForTimeout(250); } return res; };
const readForm = async (id, tag) => {
  const R = root(id); const sec = R.locator(`#reservation-sections-${id}`);
  const edit = vis(R.getByRole('button', { name: /^Edit$/ })).first(); await edit.click(); await page.waitForTimeout(3000);
  await sh(`${tag}-edit-form`);
  const f = {};
  f.text = clean(await sec.innerText()).slice(0, 3000);
  f.labels = await sec.locator('label').evaluateAll(e => e.filter(x => x.getBoundingClientRect().width > 0).map(x => x.innerText.replace(/\s+/g, ' ').trim()));
  f.inputs = await sec.locator('input, textarea').evaluateAll(e => e.filter(x => x.getBoundingClientRect().width > 0 && x.type !== 'hidden').map(x => { const lab = x.closest('.MuiFormControl-root, .MuiTextField-root, [class*=Field]')?.querySelector('label')?.innerText?.replace(/\s+/g, ' ').trim() || x.getAttribute('aria-label') || x.placeholder || x.name; return `${lab}=${x.value}${x.required ? ' [required]' : ''}${x.getAttribute('aria-required') === 'true' ? ' [aria-required]' : ''}${x.disabled ? ' [disabled]' : ''}${x.readOnly ? ' [ro]' : ''}`; }));
  f.pax = f.labels.filter(l => /pax/i.test(l)); f.paxInText = /pax range/i.test(f.text);
  f.tips = await hoverTips(sec.locator('span[aria-label]:has(svg)'));
  f.buttons = await vis(R.locator('button')).evaluateAll(e => e.filter(x => x.getBoundingClientRect().left >= 0).map(x => (x.innerText.trim() || x.getAttribute('aria-label') || '') + (x.disabled ? ' [disabled]' : '')).filter(s => /save|cancel|update|discard/i.test(s)));
  // Cancel (never save)
  const c = vis(R.getByRole('button', { name: /^(Cancel|Discard)$/ })).first(); if (await c.count()) { await c.click(); await page.waitForTimeout(1500); f.cancelled = true; }
  const dlg = vis(page.locator('[role=dialog]')); if (await dlg.count()) { f.cancelDialog = clean(await dlg.last().innerText()).slice(0, 400); const d = dlg.last().getByRole('button', { name: /discard|leave|yes|cancel/i }).first(); f.cancelDialogNote = 'dialog shown after Cancel - not confirmed; pressed Escape'; await page.keyboard.press('Escape'); }
  f.editVisibleAgain = await vis(R.getByRole('button', { name: /^Edit$/ })).count();
  out[tag] = f; };
// ---- 000894
REF = '000894'; out.on894 = await openRes(894);
await step('line2', async () => {
  const R = root(894); await R.getByRole('tab', { name: /^Itinerary/ }).click(); await page.waitForTimeout(5000);
  const rows = R.locator('tbody tr').filter({ has: page.locator('button[aria-label="Open this line\'s voucher"]') });
  out.lineCount = await rows.count(); out.lineTexts = await rows.allInnerTexts().then(a => a.map(t => t.replace(/\s+/g, ' ').slice(0, 200)));
  out.toolbarTips = await hoverTips(R.locator('button[aria-label]:visible, button[title]:visible').filter({ hasNotText: /Product Search|Add Package|Add Product|Re-price/ }).locator('xpath=self::*[not(ancestor::tbody)]'));
  for (const n of ['Re-price All', 'Grid']) { const b = vis(R.getByRole('button', { name: new RegExp(n) })).first(); if (await b.count()) { await b.hover(); await page.waitForTimeout(900); out['tip ' + n] = await tip(); out['disabled ' + n] = await b.isDisabled(); await away(); } }
  const i = out.lineCount - 1; const b = rows.nth(i).locator('button[aria-label="Edit details"]'); await b.click(); await page.waitForTimeout(3000);
  const det = rows.nth(i).locator('xpath=following-sibling::tr[1]'); out.expand1 = clean(await det.innerText()).slice(0, 2000);
  out.expandInputs1 = await det.locator('input, textarea').evaluateAll(e => e.map(x => `${x.getAttribute('aria-label') || x.placeholder || x.name}=${x.value}${x.disabled ? ' [disabled]' : ''}${x.readOnly ? ' [ro]' : ''}`));
  out.expandTips1 = await hoverTips(det.locator('span[aria-label]:has(svg)'));
  await sh('894-line1-expanded-tips'); await b.click().catch(() => {}); await page.waitForTimeout(1200);
  // Accounting tab badge "Due"
  const acc = R.getByRole('tab', { name: /^Accounting/ }); const badge = acc.locator('span').last(); await badge.hover(); await page.waitForTimeout(900); out.accountingBadgeTip = await tip(); await away();
  await R.getByRole('tab', { name: /^Summary/ }).click(); await page.waitForTimeout(3000);
});
await step('edit894', () => readForm(894, '894'));
// ---- 000828
REF = '000828'; out.on828 = await openRes(828);
await step('summary828', async () => { await sh('828-summary'); out.summary828 = clean(await root(828).locator('#reservation-sections-828').innerText()).slice(0, 2500); });
await step('edit828', () => readForm(828, '828'));
out.blocked = log; out.endRef = await shownRef(); save();
console.log(JSON.stringify(out, null, 1).slice(0, 25000));
await browser.close();
