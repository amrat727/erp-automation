// WRITE (matrix allotment 52 only, 1-24 Mar 2027 only): Allotment > open > Add Date Range (ROOM, FROM, TO, UNITS, SALE=Stop sale|On request|none) > Save.
import { session, shot, clean, toast, typeDate } from './lib.mjs';
const E = process.env; const vis = l => l.filter({ visible: true });
const okDate = s => { const d = new Date(s + ' 12:00'); return d >= new Date('2027-03-01T00:00') && d <= new Date('2027-03-24T23:59'); };
if (!okDate(E.FROM) || !okDate(E.TO)) { console.log('guard: dates outside 1-24 Mar 2027'); process.exit(1); }
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1500 });
const m = () => vis(page.locator('main')).last(); const out = { ...Object.fromEntries(['ROOM', 'FROM', 'TO', 'UNITS', 'SALE'].map(k => [k, E[k]])) };
async function choose(input, re) { await input.click(); await page.waitForTimeout(1000); const o = vis(page.getByRole('option')); const m2 = o.filter({ hasText: re }); if (!(await m2.count())) throw Error('no option ' + re + ' in ' + (await o.allInnerTexts()).join('/')); await m2.first().click(); await page.waitForTimeout(400); }
try {
  await page.goto('/suppliers/603/products'); await page.waitForTimeout(10000);
  await vis(page.getByRole('tab', { name: 'Allotment', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(m().getByText('Al Ras Heritage Inn Spring 2027 Allotment')).first().click(); await page.waitForTimeout(6000);
  await vis(m().getByRole('button', { name: 'Add Date Range' })).last().click(); await page.waitForTimeout(1200);
  const r = vis(m().locator('xpath=(.//*[normalize-space(text())="Weekdays"])[1]/ancestor::table[1]/tbody/tr')).last();
  const dates = r.getByPlaceholder('Choose a date'); await typeDate(page, dates.nth(0), E.FROM); await typeDate(page, dates.nth(1), E.TO);
  await choose(r.getByPlaceholder('All rooms'), new RegExp('^' + E.ROOM));
  await r.locator('input[type=number]').nth(0).fill(E.UNITS);
  if (E.SALE && E.SALE !== 'none') await choose(r.locator('input').last(), new RegExp(E.SALE));
  out.row = clean(await r.innerText()).replace(/\n/g, ' ');
  await shot(page, (E.TAG || 'R-allot') + '-row', false);
  api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(6000);
  const d = vis(page.getByRole('dialog')); if (await d.count()) { out.dialog = clean(await d.last().innerText()).slice(0, 400); await vis(d.last().getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); await page.waitForTimeout(4000); }
  out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`); await shot(page, (E.TAG || 'R-allot') + '-after', false);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, (E.TAG || 'R-allot') + '-error'); }
console.log(JSON.stringify(out, null, 1)); await browser.close();
