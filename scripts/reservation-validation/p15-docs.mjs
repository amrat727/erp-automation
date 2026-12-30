// 000894 header Documents: render each document (View) like a user, capture text + screenshot. Render is a POST that only builds the document.
import { start, vis, clean } from './p15-common.mjs';
import fs from 'fs';
const { browser, page, ctx, log, sh, guard, open } = await start({ allowWrites: true, TAG: 'A-doc' });
const SPECS = [
  { k: 'booking-confirmation', doc: 'Booking confirmation' },
  { k: 'itinerary', doc: 'Itinerary' },
  { k: 'agent-invoice', doc: 'Agent invoice' },
  { k: 'voucher-hotel-2nd', doc: 'Service voucher', prod: [1] },
  { k: 'voucher-safari', doc: 'Service voucher', prod: [2] },
  { k: 'voucher-hotel-1st', doc: 'Service voucher', prod: [0] },
  { k: 'lpo-hotel-2nd', doc: 'LPO (purchase order)', prod: [1] },
  { k: 'lpo-safari', doc: 'LPO (purchase order)', prod: [2] },
  { k: 'lpo-hotel-1st', doc: 'LPO (purchase order)', prod: [0] },
  { k: 'voucher-all-servicewise', doc: 'Service voucher', layout: 'Service-wise' },
].filter(s => !process.env.ONLY || new RegExp(process.env.ONLY).test(s.k));
const out = {};
const pickIn = async (combo, names) => { await combo.click(); await page.waitForTimeout(1200);
  for (const s of await vis(page.locator('[role=option][aria-selected=true]')).all()) { await s.click(); await page.waitForTimeout(300); }
  for (const n of names) { if (typeof n === 'number') await vis(page.getByRole('option')).nth(n).click(); else await vis(page.getByRole('option', { name: n, exact: true })).first().click(); await page.waitForTimeout(500); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(500); };
for (const s of SPECS) {
  const r = out[s.k] = {};
  try {
    await open(); await guard('docs ' + s.k);
    await vis(page.getByRole('button', { name: /^Documents/ })).last().click(); await page.waitForTimeout(3000);
    const d = vis(page.locator('[role=dialog]')).last(); const combos = vis(d.locator('[role=combobox]'));
    await pickIn(combos.nth(0), [s.doc]);
    if (s.prod) { await combos.nth(1).click(); await page.waitForTimeout(1200); r.productOptions = (await vis(page.getByRole('option')).allInnerTexts()).map(clean); await page.keyboard.press('Escape'); await page.waitForTimeout(400); await pickIn(combos.nth(1), s.prod); }
    if (s.layout) await pickIn(combos.nth(2), [s.layout]);
    r.form = await vis(d.locator('input')).evaluateAll(e => e.map(x => (x.placeholder || '?') + '=' + x.value));
    r.chips = (await vis(d.locator('.MuiChip-label')).allInnerTexts()).map(clean);
    await sh(s.k + '-form');
    const resps = []; const h = async res => { if (/apiproxy|runasp/.test(res.url()) && res.request().method() === 'POST' && /document|render|voucher|print/i.test(res.url())) resps.push({ url: res.url().replace(/^https:\/\/[^/]+/, ''), status: res.status(), ct: res.headers()['content-type'], req: (res.request().postData() || '').slice(0, 600), body: await res.text().catch(() => '') }); };
    page.on('response', h);
    const np = ctx.waitForEvent('page', { timeout: 30000 }).catch(() => null);
    await guard('view ' + s.k); await vis(d.getByRole('button', { name: 'View', exact: true })).last().click();
    const p2 = await np; let text = '';
    if (p2) { await p2.waitForLoadState().catch(() => {}); await p2.waitForTimeout(5000); r.url = p2.url().slice(0, 120); text = await p2.locator('body').innerText().catch(() => ''); await p2.screenshot({ path: `reports/Reservation-Validation/29dec/shots/A-doc-${s.k}.png`, fullPage: true }).catch(() => {}); await p2.close(); }
    else { await page.waitForTimeout(8000); for (let w = 0; w < 30 && await vis(page.getByText(/Preparing/)).count(); w++) await page.waitForTimeout(3000); for (const f of page.frames()) { if (f === page.mainFrame()) continue; const t = await f.locator('body').innerText().catch(() => ''); if (t.length > text.length) text = t; }
      if (!text) text = await vis(page.locator('[role=dialog]')).last().innerText().catch(() => ''); await sh(s.k); }
    page.off('response', h);
    r.render = resps.map(x => `${x.status} ${x.url} ${x.ct} req=${x.req}`);
    const html = resps.find(x => /html/.test(x.ct || ''))?.body; if (html) fs.writeFileSync(`scratch/res29/docs/${s.k}.html`, html);
    r.text = clean(text).slice(0, 6000);
    r.toast = clean(await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  } catch (e) { r.error = String(e).split('\n')[0].slice(0, 250); await sh('err-' + s.k); }
  fs.writeFileSync('scratch/res29/p15-docs.json', JSON.stringify(out, null, 1));
}
out.log = log.filter(l => !/^  ->/.test(l)).slice(-20).map(l => l.slice(0, 300)); fs.writeFileSync('scratch/res29/p15-docs.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.text ? { ...v, text: v.text.slice(0, 300) } : v])), null, 1).slice(0, 8000));
await browser.close();
