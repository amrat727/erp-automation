// WRITE (own supplier 603): Products > Hotel > Allotment > Add Allotment through the screen. PROBE=1: fill, no save.
import { session, shot, clean, toast, typeDate, rec } from './lib.mjs';
const E = process.env; const PROBE = E.PROBE === '1'; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: !PROBE }); await page.setViewportSize({ width: 1500, height: 1500 });
const main = () => vis(page.locator('main')).last(); const out = {};
const bodies = []; page.on('request', q => { if (['POST', 'PUT'].includes(q.method()) && /allotments/.test(q.url())) bodies.push(q.postData() || ''); });
// [room or 'All rooms', from, to, market, units, sale]
const ROWS = JSON.parse(E.ROWS).map(r => [r[0], r[1], r[2], r[3], r[4], r[5] ? new RegExp(r[5]) : null]);
async function choose(input, re) { await input.click(); await page.waitForTimeout(1000); const o = vis(page.getByRole('option')); const all = await o.allInnerTexts(); const m = o.filter({ hasText: re }); if (!(await m.count())) throw Error('no option ' + re + ' in ' + all.join('/')); await m.first().click(); await page.waitForTimeout(400); return all; }
try {
  await page.goto('/suppliers/603/products'); await page.waitForTimeout(10000);
  await vis(page.getByRole('tab', { name: 'Allotment', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(main().getByRole('button', { name: /^Add\s*Allotment/ })).last().click(); await page.waitForTimeout(6000);
  await page.getByPlaceholder('Enter an allotment name').fill(E.NAME);
  out.contracts = await choose(page.getByPlaceholder('Any approved contract'), new RegExp(E.CONTRACT));
  const hdr = d => vis(main().locator(`xpath=(.//*[normalize-space(text())="${d}"])[1]/following::input[1]`)).first();
  await typeDate(page, hdr('Valid from'), E.VF); await typeDate(page, hdr('Valid to'), E.VT);
  const tb = () => vis(main().locator('xpath=(.//*[normalize-space(text())="Weekdays"])[1]/ancestor::table[1]/tbody/tr'));
  for (let i = 0; i < ROWS.length; i++) {
    if (i >= 2) { await vis(main().locator('xpath=(.//*[normalize-space(text())="Weekdays"])[1]/ancestor::table[1]/following::button[normalize-space(.)="Add"][1]')).first().click(); await page.waitForTimeout(800); }
    const [room, f, t, mkt, units, sale] = ROWS[i]; const r = tb().nth(i);
    const dates = r.getByPlaceholder('Choose a date'); await typeDate(page, dates.nth(0), f); await typeDate(page, dates.nth(1), t);
    if (i >= 2) { const ri = r.locator('input[placeholder="All rooms"], input').filter({ hasNot: page.locator('x') }); const roomIn = r.getByPlaceholder('All rooms'); if (room !== 'All rooms') await choose(roomIn, new RegExp('^' + room)); }
    if (mkt !== 'All markets') out['mk' + i] = await choose(r.getByPlaceholder('All markets'), new RegExp('^' + mkt + '$'));
    const nums = r.locator('input[type=number]'); await nums.nth(0).fill(units);
    if (sale) { const s = r.locator('input').last(); out['sale' + i] = await choose(s, sale); }
    out['row' + i] = clean(await r.innerText()).replace(/\n/g, ' ').slice(0, 160);
  }
  await page.getByPlaceholder('Anything to note about this allotment').fill(E.REMARKS);
  await shot(page, 'c-allot-' + E.TAG + '-' + (PROBE ? 'probe' : 'filled'));
  if (!PROBE) { api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(7000);
    const red = await page.evaluate(() => [...document.querySelectorAll('main *, [role=dialog] *, [role=alert] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 1 && e.innerText.length < 200).map(e => e.innerText.trim()));
    out.msgs = [...new Set(red)]; out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 250)}`);
    const p = api.find(a => a.m === 'POST' && /allotments/.test(a.url) && a.status < 300); if (p) { try { const j = JSON.parse(p.res); out.id = j.id ?? j; } catch {} rec({ kind: 'allotment', id: out.id, name: E.NAME }); }
    try { const b = JSON.parse(bodies.pop()); out.body = { contract: b.serviceContractId, blocks: (b.blocks || []).length, days: (b.days || []).length, sample: (b.days || []).filter(d => true).map(d => `${d.allotmentDate} p${d.supplierProductId} m${d.marketId} u${d.maxUnits} req${d.isOnRequest} blk${d.isBlocked}`) }; } catch { }
    await shot(page, 'c-allot-' + E.TAG + '-after'); }
} catch (e) { out.error = String(e).slice(0, 500); await shot(page, 'c-allot-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 5000)); await browser.close();
