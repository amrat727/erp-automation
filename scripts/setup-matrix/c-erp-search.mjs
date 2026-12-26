// READ ONLY (searches allowed): ERP Product Search > Hotel > Dubai, 1 room 2 adults, for AGENT; reads Al Ras Heritage Inn offers. env AGENT='Horizon' FROM=2027-06-07 TO=2027-06-09 TAG
import { session, shot, clean } from './lib.mjs';
const E = process.env; const FROM = new Date(E.FROM + 'T12:00:00'), TO = new Date(E.TO + 'T12:00:00');
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true }); const out = { AGENT: E.AGENT, FROM: E.FROM, TO: E.TO }; const resp = [];
page.on('response', async r => { if (/\/hotel\/search/.test(r.url())) resp.push(await r.text().catch(() => '')); }); const reqs = []; page.on('request', q => { if (/\/hotel\/search/.test(q.url())) reqs.push(q.url().replace(/^https:..[^/]+/, '') + ' ' + (q.postData() || '').slice(0, 400)); });
const TODAY = new Date(); const monthsAhead = d => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
try {
  await page.goto('/product-search'); await page.waitForTimeout(9000);
  const ag = vis(page.getByPlaceholder('Select agent')).first(); await ag.click(); await ag.fill(E.AGENT); await page.waitForTimeout(2500);
  const opts = vis(page.getByRole('option')); out.agentOptions = (await opts.allInnerTexts()).slice(0, 5); await opts.filter({ hasText: new RegExp(E.AGENT) }).nth(+(E.NTH || 0)).click(); await page.getByRole('button', { name: /^Continue/ }).click(); await page.waitForTimeout(6000);
  await vis(page.getByPlaceholder(/^(Enter|Search) city$/)).first().click(); await page.keyboard.type('Dubai', { delay: 60 }); await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
  await vis(page.getByPlaceholder('Check-in – Check-out')).first().click(); await page.waitForTimeout(800);
  for (let i = 0; i < monthsAhead(FROM) - (+(E.OFF ?? 1)); i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(FROM.getDate()), exact: true }).first().click();
  for (let i = 0; i < monthsAhead(TO) - monthsAhead(FROM); i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(TO.getDate()), exact: true }).first().click(); await page.waitForTimeout(800);
  const sr = page.waitForResponse(r => /\/hotel\/search/.test(r.url()), { timeout: 150000 });
  await page.getByRole('button', { name: 'Search Hotels' }).click(); out.status = (await sr).status(); await page.waitForTimeout(9000);
  let j = null; try { j = JSON.parse(resp[resp.length - 1]); } catch { }
  const hotels = j?.hotels || j?.items || j?.results || []; out.hotelCount = hotels.length; const h = hotels.find(x => /Al Ras/.test(x.name || ''));
  out.found = !!h; if (h) out.offers = (h.rooms || h.offers || []).map(r => `${r.name} ${r.mealType || r.board || ''} | ${r.currency || h.currency} ${r.totalPrice}${r.onRequest ? ' ONREQ' : ''}`);
  const card = vis(page.getByText('Al Ras Heritage Inn')).first(); if (await card.count()) await card.scrollIntoViewIfNeeded();
  await shot(page, 'C-erp-' + (E.TAG || 'search'), false);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, 'C-erp-error', false); }
out.req = reqs; out.names = (() => { try { return (JSON.parse(resp[resp.length - 1]).hotels || []).map(h => h.name); } catch { return []; } })(); console.log(JSON.stringify(out)); await browser.close();
