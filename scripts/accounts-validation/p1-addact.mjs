// WRITE (own booking, user OK): reservation > Product Search > Activity > Dubai on <date> > Add first own activity
//  node p1-addact.mjs <event> <resId> "<DD Mon YYYY>"
import { session, shot, typeDate } from './post-lib.mjs';
const [EV, RES, DATE] = process.argv.slice(2);
const { browser, page, log } = await session();
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async p => { const r = await fetch(base + p, { headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
try {
  await page.goto(`/reservations/${RES}`); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
  await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click(); await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'Product Search' }).filter({ visible: true }).last().click(); await page.waitForTimeout(4000);
  await page.getByRole('button', { name: /^Activit/ }).filter({ visible: true }).first().click(); await page.waitForTimeout(3000);
  await page.getByPlaceholder('Enter destination').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
  await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 });
  await typeDate(page, page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).last(), DATE);
  const sr = page.waitForResponse(r => /activit/i.test(r.url()) && /search/i.test(r.url()), { timeout: 120000 });
  await page.getByRole('button', { name: 'Search Activities' }).click(); const srr = await sr; console.log('search', srr.status(), srr.url().replace(/^.*\.(net|dev)/, ''));
  await page.waitForTimeout(8000);
  const btns = page.getByRole('button', { name: /Add to Itinerary|^Select|^Book|^Add$/ }).filter({ visible: true });
  console.log('RESULTS', await btns.count(), clean(await page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible').last().innerText().catch(() => '')).slice(0, 2500));
  await shot(page, `p1-${EV}-activity-results`);
  const oryx = page.getByText(/Arabian Oryx/).filter({ visible: true }).first();
  const scope = (await oryx.count()) ? oryx.locator('xpath=ancestor::*[.//button[contains(normalize-space(.),"Add to Itinerary") or starts-with(normalize-space(.),"Select") or starts-with(normalize-space(.),"See ")]][1]') : page;
  const see = scope.getByRole('button', { name: /^(See|Select|View) / }).filter({ visible: true }).first(); if (await see.count()) { await see.click(); await page.waitForTimeout(3000); console.log('OPENED OPTIONS'); }
  const add = page.getByRole('button', { name: 'Add to Itinerary' }).filter({ visible: true }).first();
  if (await add.count()) { await add.click(); await page.waitForTimeout(3000);
    const dd = page.locator('.MuiDialog-paper:visible').last(); if (await dd.count()) { console.log('ADD DIALOG', clean(await dd.innerText()).slice(0, 800)); await shot(page, `p1-${EV}-act-dialog`); await dd.getByRole('button', { name: /^(Add( to Itinerary)?|Confirm|Save|Yes|OK|Continue)/i }).last().click().catch(() => {}); }
    await page.waitForTimeout(12000); } else console.log('NO ADD BUTTON');
  const it = await api(`/reservations/${RES}/itinerary`);
  console.log('LINES', JSON.stringify((Array.isArray(it) ? it : []).map(l => ({ id: l.id, d: l.description, sell: l.amount, cost: l.cost, tax: l.sellTaxAmount, status: l.status?.name, supplier: l.supplierName, st: l.serviceTypeName ?? l.serviceType }))));
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, `p1-${EV}-act-error`); }
console.log(log.filter(x => /SENT (POST|PUT)/.test(x) && !/ai\//.test(x)).map(x => x.slice(0, 300)).join('\n'));
await browser.close();
