// WRITE (own supplier 603): Products > Hotel > Allotment > Add Allotment through the screen. PROBE=1: fill, no save.
import { session, shot, clean, toast, typeDate, rec } from './lib.mjs';
const E = process.env; const PROBE = E.PROBE === '1'; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: !PROBE }); await page.setViewportSize({ width: 1500, height: 1500 });
const main = () => vis(page.locator('main')).last(); const out = {};
const bodies = []; page.on('request', q => { if (['POST', 'PUT'].includes(q.method()) && /allotments/.test(q.url())) bodies.push(q.postData() || ''); });
// [room or 'All rooms', from, to, market, units, sale]
const ROWS = [
  ['Deluxe Creek View Room', '01 Mar 2027', '24 Mar 2027', 'All markets', '3', null],
  ['Superior Room', '01 Mar 2027', '24 Mar 2027', 'All markets', '6', null],
  ['Deluxe Creek View Room', '31 Mar 2027', '30 Apr 2027', 'All markets', '3', null],
  ['Superior Room', '31 Mar 2027', '30 Apr 2027', 'All markets', '6', null],
  ['Deluxe Creek View Room', '10 Mar 2027', '12 Mar 2027', 'All markets', '0', /On request/],
  ['Deluxe Creek View Room', '15 Mar 2027', '17 Mar 2027', 'All markets', '3', /Stop sale/],
  ['Deluxe Creek View Room', '20 Mar 2027', '20 Mar 2027', 'All markets', '0', null],
  ['All rooms', '25 Mar 2027', '27 Mar 2027', 'Indian Subcontinent', '4', null],
  ['All rooms', '28 Mar 2027', '30 Mar 2027', 'GCC', '4', null],
];
async function choose(input, re) { await input.click(); await page.waitForTimeout(1000); const o = vis(page.getByRole('option')); const all = await o.allInnerTexts(); const m = o.filter({ hasText: re }); if (!(await m.count())) throw Error('no option ' + re + ' in ' + all.join('/')); await m.first().click(); await page.waitForTimeout(400); return all; }
try {
  await page.goto('/suppliers/603/products'); await page.waitForTimeout(10000);
  await vis(page.getByRole('tab', { name: 'Allotment', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(main().getByRole('button', { name: /^Add\s*Allotment/ })).last().click(); await page.waitForTimeout(6000);
  await page.getByPlaceholder('Enter an allotment name').fill('Al Ras Heritage Inn Spring 2027 Allotment');
  out.contracts = await choose(page.getByPlaceholder('Any approved contract'), /Spring 2027 All Markets|ARH-27-ALL/);
  const hdr = d => vis(main().locator(`xpath=(.//*[normalize-space(text())="${d}"])[1]/following::input[1]`)).first();
  await typeDate(page, hdr('Valid from'), '01 Mar 2027'); await typeDate(page, hdr('Valid to'), '30 Apr 2027');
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
  await page.getByPlaceholder('Anything to note about this allotment').fill('Spring 2027: 3 Deluxe Creek View and 6 Superior rooms a night. Deluxe on request 10-12 Mar, stop sale 15-17 Mar (floor refurbishment), sold out 20 Mar. 25-27 Mar for the Indian Subcontinent market, 28-30 Mar for GCC.');
  await shot(page, 's5-allotment-' + (PROBE ? 'probe' : 'filled'));
  if (!PROBE) { api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(7000);
    const red = await page.evaluate(() => [...document.querySelectorAll('main *, [role=dialog] *, [role=alert] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 1 && e.innerText.length < 200).map(e => e.innerText.trim()));
    out.msgs = [...new Set(red)]; out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 250)}`);
    const p = api.find(a => a.m === 'POST' && /allotments/.test(a.url) && a.status < 300); if (p) { try { const j = JSON.parse(p.res); out.id = j.id ?? j; } catch {} rec({ kind: 'allotment', id: out.id, name: 'Al Ras Heritage Inn Spring 2027 Allotment' }); }
    try { const b = JSON.parse(bodies.pop()); out.body = { contract: b.serviceContractId, blocks: (b.blocks || []).length, days: (b.days || []).length, sample: (b.days || []).filter(d => ['2027-03-10', '2027-03-15', '2027-03-20', '2027-03-25', '2027-03-28'].includes(d.allotmentDate)).map(d => `${d.allotmentDate} p${d.supplierProductId} m${d.marketId} u${d.maxUnits} req${d.isOnRequest} blk${d.isBlocked}`) }; } catch { }
    await shot(page, 's5-allotment-after'); }
} catch (e) { out.error = String(e).slice(0, 500); await shot(page, 's5-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 5000)); await browser.close();
