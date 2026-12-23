// Supplier 602 > Products > Desert Safari > Contract > Add Contract.
// PROBE=1 (saves blocked): one wrong value per case on a fresh form. Otherwise WRITE: the realistic 2027 contract (AED, adult 150 / child 110 / infant 0).
// NAME / PRIORITY env override for the second-contract (same priority) check.
import { session, shot, clean, toast, typeDate, rec } from './lib.mjs';
import fs from 'fs';
const PROBE = process.env.PROBE === '1';
const { browser, page, log, api } = await session({ allowWrites: !PROBE }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const field = (label, tag = 'input') => vis(page.locator(`xpath=//main//*[normalize-space(text())="${label}"]/following::${tag}[1]`)).first();
const out = {}; const bodies = []; page.on('request', q => { if (['POST', 'PUT'].includes(q.method()) && /contracts/.test(q.url())) bodies.push(q.postData() || ''); });
const S = { name: process.env.NAME || 'Al Wasl Evening Desert Safari 2027', code: process.env.CODE || 'AWDS-2027', priority: process.env.PRIORITY || '1',
  vf: process.env.VF || '01 Jan 2027', vt: process.env.VT || '31 Dec 2027', sf: '23 Dec 2026', st: process.env.VT || '31 Dec 2027', bookBefore: '1', adult: process.env.ADULT || '150', child: process.env.CHILD || '110', infant: '0' };
async function openForm() { await page.goto('/suppliers/602/products'); await page.waitForTimeout(10000);
  await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: /^Desert Safari/ }).first().click(); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(page.getByRole('button', { name: /^Add\s*Contract$/ })).last().click(); await page.waitForTimeout(5000); }
const dateIn = label => field(label);
async function fillBase(o = {}) { const s = { ...S, ...o };
  await page.getByPlaceholder('Enter a contract name').fill(s.name); await page.getByPlaceholder('Enter a short code').fill(s.code);
  const cur = page.getByPlaceholder('Choose a currency'); await cur.click(); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: /AED|UAE Dirham/ }).first().click();
  await field('Priority').fill(s.priority);
  for (const [l, v] of [['Valid from', s.vf], ['Valid to', s.vt], ['Sell from', s.sf], ['Sell to', s.st]]) await typeDate(page, dateIn(l), v);
  await field('Book before').fill(s.bookBefore);
  await vis(page.getByRole('button', { name: 'Add Rate' })).last().click(); await page.waitForTimeout(1500);
  const row = vis(main().locator('xpath=.//*[normalize-space(text())="Rates"]/following::tbody[1]/tr')).first();
  const dates = row.getByPlaceholder('Choose a date'); await typeDate(page, dates.nth(0), s.rf || s.vf); await typeDate(page, dates.nth(1), s.rt || s.vt);
  const nums = row.locator('input[type=number]'); await nums.nth(2).fill(s.adult); await nums.nth(3).fill(s.child); await nums.nth(4).fill(s.infant);
  out.validDays = await row.locator('[role=checkbox]').evaluateAll(e => e.map(x => `${x.getAttribute('aria-label')}=${x.getAttribute('aria-checked')}`));
  await vis(page.getByRole('button', { name: 'Add Cancellation Policy' })).last().click(); await page.waitForTimeout(1500);
  const crow = vis(main().locator('xpath=.//*[normalize-space(text())="Cancellation policy"]/following::tbody[1]/tr')).first();
  const cd = crow.getByPlaceholder('Choose a date'); await typeDate(page, cd.nth(0), s.vf); await typeDate(page, cd.nth(1), s.vt);
  const cn = crow.locator('input[type=number]'); await cn.nth(0).fill('0'); await cn.nth(1).fill('1'); await cn.nth(2).fill(s.cancelPct || '100');
  await crow.locator('input[type=text]').last().fill('Within 24 hours of pick-up').catch(() => {});
  await vis(page.getByRole('button', { name: 'Add Cancellation Policy' })).last().click(); await page.waitForTimeout(1500);
  const nrow = vis(main().locator('xpath=.//*[normalize-space(text())="Cancellation policy"]/following::tbody[1]/tr')).nth(1);
  const nd = nrow.getByPlaceholder('Choose a date'); await typeDate(page, nd.nth(0), s.vf); await typeDate(page, nd.nth(1), s.vt);
  await nrow.locator('input[type=checkbox]').first().check().catch(async () => await nrow.locator('[role=checkbox]').first().click());
  const nn = nrow.locator('input[type=number]'); const last = (await nn.count()) - 1; await nn.nth(last).fill('100');
  await nrow.locator('input[type=text]').last().fill('No-show').catch(() => {});
  await page.getByPlaceholder('What the rates include').fill('Hotel pick-up and drop-off in Dubai, shared 4x4 Land Cruiser, dune drive, camel ride, sand-boarding, henna, BBQ dinner, soft drinks, water, tea and coffee, live shows.');
  await page.getByPlaceholder('Anything to note about this contract').fill('Net rates in AED including 5% VAT. Child 3-11 years; infants 0-2 free (no seat in the dune drive). Pick-up outside Deira-Dubai Marina AED 100 per vehicle.');
  if (o.after) await o.after(); }
async function save() { api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(4000);
  const red = await page.evaluate(() => [...document.querySelectorAll('main *, [role=dialog] *, [role=alert] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 1 && e.innerText.length < 200).map(e => e.innerText.trim()));
  const dlg = vis(page.locator('[role=dialog]')).last(); const dialog = (await dlg.count()) ? clean(await dlg.innerText()) : '';
  const body = (() => { try { const j = JSON.parse(bodies.pop() || 'null'); return j && { validFrom: j.validFrom, validTo: j.validTo, sellFrom: j.sellFrom, sellTo: j.sellTo, priority: j.priority, bookBefore: j.bookBefore ?? j.bookBeforeValue, rates: JSON.stringify(j.paxRates).slice(0, 400), cancel: JSON.stringify(j.cancellationPolicies || j.cancellations || '').slice(0, 300), keys: Object.keys(j).join(',') }; } catch { return null; } })(); bodies.length = 0;
  return { body, msgs: [...new Set(red)].filter(t => !/^(Cancel|\*)$/.test(t)), dialog, toast: await toast(page), tried: log.filter(l => /(BLOCKED|SENT) (POST|PUT)/.test(l) && !/ai\/history/.test(l)).map(l => l.slice(0, 2500)), api: api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 250)}`) }; }
try {
  if (PROBE) {
    const C = { 'valid-to-before-from': { vt: '31 Dec 2026', st: '31 Dec 2026' }, 'sell-to-after-valid-to': { st: '31 Jan 2028' }, 'sell-from-after-sell-to': { sf: '15 Jan 2028', st: '31 Dec 2027' },
      'priority-minus': { priority: '-1' }, 'rate-negative': { adult: '-150' }, 'rate-outside-validity': { rt: '31 Jan 2028' }, 'cancel-150pct': { cancelPct: '150' }, 'book-before-minus': { bookBefore: '-3' },
      'child-dearer-than-adult': { child: '300' } };
    for (const [id, o] of Object.entries(C)) { if (process.env.ONLY && !new RegExp(process.env.ONLY).test(id)) continue; log.length = 0;
      try { await openForm(); await fillBase(o); out[id] = await save(); } catch (e) { out[id] = { error: String(e).slice(0, 250) }; }
      await shot(page, 'p2-' + id, false); console.log(id.padEnd(24), JSON.stringify(out[id]).slice(0, 360)); }
  } else {
    await openForm(); await fillBase(); await shot(page, 'p2-contract-filled'); out.save = await save();
    const p = api.find(a => /POST/.test(a.m) && /contract/i.test(a.url) && a.status < 300); if (p) { try { out.contractId = JSON.parse(p.res).id ?? +p.res; } catch { out.contractId = p.res.slice(0, 30); } rec({ kind: 'contract', id: out.contractId, name: S.name, priority: S.priority }); }
    await page.waitForTimeout(3000); out.after = clean(await main().innerText()).split('Rate Check').pop().slice(0, 2500); await shot(page, 'p2-contract-after');
    console.log(JSON.stringify(out, null, 1).slice(0, 5000));
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p2-error'); console.log(out.error); }
const FN = `scratch/con23/p2-${PROBE ? 'probe' : 'write'}.json`; fs.writeFileSync(FN, JSON.stringify({ ...(fs.existsSync(FN) ? JSON.parse(fs.readFileSync(FN, 'utf8')) : {}), ...out }, null, 1));
await browser.close();
