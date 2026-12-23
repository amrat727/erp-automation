// READ-ONLY (search allowed): KAN-249 check. Product Search > Transfer > Point to Point, Dubai, FROM -> TO, 15 Mar 2027 11:30, PAX adults, agent Blue Lagoon.
// Prints the Al Wasl offers (price, vehicle) from the search answer and the screen.
import { session, shot, clean, typeDate } from './lib.mjs';
import fs from 'fs';
const FROM = process.env.FROM || 'Dubai International Airport (DXB)', TO = process.env.TO || 'Burj Khalifa', TAG = process.env.TAG || 'dxb-bk', MODE = process.env.MODE || 'Point to Point';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true }); const out = { FROM, TO, MODE }; const resp = [];
page.on('response', async r => { if (/transfer/i.test(r.url()) && r.request().method() === 'POST') resp.push({ url: r.url(), body: await r.text().catch(() => '') }); });
try {
  await page.goto('/product-search'); await page.waitForTimeout(9000);
  const ag = vis(page.getByPlaceholder('Select agent')).first(); await ag.click(); await ag.fill('Blue Lagoon'); await page.waitForTimeout(2500); await vis(page.getByRole('option')).nth(1).click(); await page.getByRole('button', { name: /^Continue/ }).click(); await page.waitForTimeout(6000);
  await vis(page.getByRole('button', { name: 'Transfer', exact: true })).first().click(); await page.waitForTimeout(2500);
  await vis(page.getByRole('button', { name: MODE, exact: true })).first().click(); await page.waitForTimeout(800);
  const city = vis(page.getByPlaceholder('Search city')).first(); await city.click(); await city.fill('Dubai'); await page.waitForTimeout(1800); await vis(page.getByRole('option')).filter({ hasText: /^Dubai/ }).first().click(); await page.waitForTimeout(2000);
  const ins = vis(page.locator('main input')).filter({ has: page.locator('xpath=self::*[not(@type="checkbox")]') });
  const pick = async (lbl, v) => { const i = vis(page.locator(`xpath=//main//*[normalize-space(text())="${lbl}"]/following::input[1]`)).first(); await i.click(); await page.waitForTimeout(1200); out[lbl + 'Options'] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 20); await i.fill(v.slice(0, 8)); await page.waitForTimeout(1500); await vis(page.getByRole('option')).filter({ hasText: v }).first().click(); await page.waitForTimeout(600); };
  const labels = await page.evaluate(() => [...document.querySelectorAll('main label, main span, main p')].map(e => e.innerText.trim()).filter(t => /^(Pickup|Drop-off|From|To)/.test(t)).slice(0, 6)); out.labels = labels;
  const pl = labels.find(t => /^(Pickup|From)/.test(t)).replace(/\*$/, ''), dl = labels.find(t => /^(Drop-off|To)/.test(t)).replace(/\*$/, '');
  await pick(pl, FROM); await pick(dl, TO);
  await typeDate(page, vis(page.getByPlaceholder('DD MMM YYYY')).first(), process.env.DATE || '15 Mar 2027');
  const PAX = +(process.env.PAX || 2); if (PAX !== 2) { await vis(page.locator('main input[value*="adult"]')).first().click(); await page.waitForTimeout(1200);
    for (let k = 2; k < PAX; k++) { await vis(page.getByRole('button', { name: 'Increase' })).first().click(); await page.waitForTimeout(300); }
    await vis(page.getByRole('button', { name: 'Apply', exact: true })).last().click().catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(800); }
  out.pax = await vis(page.locator('main input[value*="adult"]')).first().inputValue();
  await vis(page.getByRole('button', { name: 'Search Transfers' })).first().click(); await page.waitForTimeout(15000);
  out.calls = resp.map(r => r.url.replace(/^https?:\/\/[^/]+/, ''));
  const last = resp[resp.length - 1]; let j = null; try { j = JSON.parse(last.body); } catch { }
  const list = j ? (j.transfers || j.offers || j.items || j.results || []) : [];
  out.count = list.length; out.alWasl = list.filter(x => /PILOT|Al Wasl|Sedan/i.test(JSON.stringify(x))).map(x => `${x.name || x.title || x.vehicleName} | ${x.vehicleType || x.vehicle || ''} | ${x.currency} ${x.totalPrice ?? x.price} | supplier ${x.supplierName || x.provider || ''} | ${x.code || x.transferCode || x.id || ''}`).slice(0, 10);
  if (!list.length && last) out.raw = last.body.slice(0, 1200);
  const m = clean(await vis(page.locator('main')).last().innerText()); const k = m.search(/Private Transfer Dubai|No transfers found|Sedan/); out.screen = m.slice(Math.max(0, k - 200), k + 800);
  await shot(page, `k249-search-${TAG}`);
} catch (e) { out.error = String(e).split('\n')[0]; await shot(page, `k249-search-${TAG}-error`); }
fs.writeFileSync(`scratch/con23/k249-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 4000));
await browser.close();
