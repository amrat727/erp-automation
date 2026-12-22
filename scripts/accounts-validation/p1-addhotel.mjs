// WRITE (user OK): reservation > Itinerary > Product Search > Hotel > Bastakiya Courtyard Hotel > Add to Itinerary
//  node p1-addhotel.mjs <event> <resId> <from> <to>
import { session, shot } from './post-lib.mjs';
import fs from 'fs';
const [EV, RES, FROM_S, TO_S] = process.argv.slice(2);
const { browser, page, log } = await session();
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async (m, p) => { const r = await fetch(base + p, { method: m, headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
const TODAY = new Date(), FROM = new Date(FROM_S + 'T12:00:00'), TO = new Date(TO_S + 'T12:00:00');
const monthsAhead = d => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
const out = { event: EV, resId: +RES };
try {
  await page.goto(`/reservations/${RES}`); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
  await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'Product Search' }).filter({ visible: true }).last().click(); await page.waitForTimeout(4000);
  await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30000 });
  await page.getByPlaceholder('Check-in – Check-out').filter({ visible: true }).first().click(); await page.waitForTimeout(800);
  for (let i = 0; i < monthsAhead(FROM); i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(FROM.getDate()), exact: true }).first().click();
  for (let i = 0; i < monthsAhead(TO) - monthsAhead(FROM); i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(TO.getDate()), exact: true }).first().click(); await page.waitForTimeout(800);
  const sr = page.waitForResponse(r => /\/hotel\/search/.test(r.url()), { timeout: 120000 });
  await page.getByRole('button', { name: 'Search Hotels' }).click(); const srr = await sr; console.log('search', srr.status());
  const name = page.locator('main').getByText('Bastakiya Courtyard Hotel', { exact: true }).first(); await name.waitFor({ timeout: 150000 });
  const card = name.locator('xpath=ancestor::*[.//button[normalize-space(.)="Add to Itinerary"] or .//button[starts-with(normalize-space(.),"See ")]][1]');
  const see = card.getByRole('button', { name: /^See [0-9]+ rooms?/ }); if (await see.isVisible().catch(() => false)) { await see.click(); await page.waitForTimeout(2500); }
  await shot(page, `p1-${EV}-hotel-offer`);
  const btn = card.getByRole('button', { name: 'Add to Itinerary', exact: true }).first();
  out.offer = clean(await btn.locator('xpath=ancestor::*[.//button[normalize-space(.)="Policy"]][1]').innerText().catch(() => '')).slice(0, 700); console.log('OFFER', out.offer);
  await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForTimeout(3000);
  const dd = page.locator('.MuiDialog-paper:visible').last();
  if (await dd.count()) { console.log('ADD DIALOG', clean(await dd.innerText()).slice(0, 800)); await shot(page, `p1-${EV}-add-dialog`); await dd.getByRole('button', { name: /^(Add( to Itinerary)?|Confirm|Save|Yes|OK|Continue)/i }).last().click(); }
  await page.waitForTimeout(12000);
  const it = await api('GET', `/reservations/${RES}/itinerary`);
  out.lines = (Array.isArray(it) ? it : it?.items || []).map(l => ({ id: l.id, d: l.description, sell: l.amount, cost: l.cost, status: l.status?.name ?? l.status, from: l.serviceDate, to: l.serviceEndDate, supplier: l.supplierName }));
  console.log('LINES', JSON.stringify(out.lines));
  await page.goto(`/reservations/${RES}`); await page.waitForTimeout(10000); await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(4000);
  await shot(page, `p1-${EV}-itinerary`); console.log('PAGE', clean(await page.locator('main').innerText()).slice(0, 1000));
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, `p1-${EV}-error`); }
fs.writeFileSync(`scratch/acct22/${EV}-hotel.json`, JSON.stringify(out, null, 1));
console.log(log.filter(x => /SENT (POST|PUT)/.test(x) && !/ai\//.test(x)).map(x => x.slice(0, 250)).join('\n'));
await browser.close();
