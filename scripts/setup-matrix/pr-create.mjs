// WRITE (own supplier 603, fork 4 promotions): Products > Promotions > Add Promotion through the SCREEN, then Submit for approval + Approve.
// arg: JSON spec {name, code, combinable, stack, with:[names], sellFrom, sellTo, discount:{from,to,value,type,market}, staypay:{from,to,stay,free}, transfer:{from,to}, value:{from,to,text}, remarks, noApprove}
import { session, shot, clean, toast, typeDate, rec } from './lib.mjs';
const S = JSON.parse(process.argv[2]); const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: process.env.PROBE !== '1' }); await page.setViewportSize({ width: 1500, height: 1600 });
const main = () => vis(page.locator('main')).last(); const out = { name: S.name };
const field = l => vis(main().locator(`xpath=.//*[normalize-space(text())="${l}"]/following::input[1]`)).first();
const card = b => vis(main().locator(`xpath=.//*[normalize-space(text())="${b}"]/ancestor::*[.//input[@type="checkbox"]][1]`)).first();
const cardRow = b => vis(main().locator(`xpath=(.//*[normalize-space(text())="${b}"])[1]/following::tbody[1]/tr`)).first();
const bodies = []; page.on('request', q => { if (['POST', 'PUT'].includes(q.method()) && /promotion/i.test(q.url())) bodies.push(q.url() + ' ' + (q.postData() || '')); });
async function choose(input, re, multi) { await input.click(); await page.waitForTimeout(1000); const o = vis(page.getByRole('option')); const all = await o.allInnerTexts(); const m = o.filter({ hasText: re });
  if (!(await m.count())) throw Error('no option ' + re + ' in ' + all.join(' / ')); await m.first().click(); await page.waitForTimeout(500); if (multi) await page.keyboard.press('Escape'); return all; }
async function toggleCard(b, on) { const c = card(b); const sw = c.locator('input[type=checkbox]').first(); const is = await sw.isChecked(); if (is !== on) { await sw.click({ force: true }); await page.waitForTimeout(1000); } }
try {
  await page.goto('/suppliers/603/products'); await page.waitForTimeout(10000);
  await vis(page.getByRole('tab', { name: 'Promotions' })).last().click(); await page.waitForTimeout(5000);
  await vis(page.getByRole('button', { name: /Add Promotion/ })).last().click(); await page.waitForTimeout(5000);
  await page.getByPlaceholder('Promotion name').fill(S.name); if (S.code) await field('Code').fill(S.code);
  out.contracts = await choose(page.getByPlaceholder('All approved contracts'), /Spring 2027 All Markets/, true);
  if (S.combinable) { const sw = vis(main().locator('xpath=.//*[normalize-space(text())="Combinable"]/following::input[@type="checkbox"][1]')).first(); await sw.click({ force: true }); await page.waitForTimeout(800);
    if (S.stack) out.stackOpts = await choose(field('When stacked'), new RegExp('^' + S.stack + '$'));
    for (const w of S.with || []) out['with_' + w] = await choose(field('Combinable with'), new RegExp(w), true); }
  if (S.sellFrom) await typeDate(page, field('Sell from'), S.sellFrom); if (S.sellTo) await typeDate(page, field('Sell to'), S.sellTo);
  await toggleCard('Discount', !!S.discount);
  if (S.discount) { const r = cardRow('Discount'); const d = r.getByPlaceholder('Choose a date'); await typeDate(page, d.nth(0), S.discount.from); await typeDate(page, d.nth(1), S.discount.to);
    if (S.discount.type && S.discount.type !== 'Percentage') await choose(r.locator('input').nth(2), new RegExp(S.discount.type));
    const n = r.locator('input[type=number]'); await n.nth(0).fill(String(S.discount.value));
    if (S.discount.market) await choose(r.getByPlaceholder('All markets'), new RegExp('^' + S.discount.market + '$'), true); out.discRow = clean(await r.innerText()).replace(/\n/g, ' '); }
  if (S.staypay) { await toggleCard('Stay / pay', true); const r = cardRow('Stay / pay'); const d = r.getByPlaceholder('Choose a date'); await typeDate(page, d.nth(0), S.staypay.from); await typeDate(page, d.nth(1), S.staypay.to);
    const n = r.locator('input[type=number]'); await n.nth(0).fill(String(S.staypay.stay)); await n.nth(1).fill(String(S.staypay.free)); out.spRow = clean(await r.innerText()).replace(/\n/g, ' '); }
  if (S.transfer) { await toggleCard('Transfer free', true); const r = cardRow('Transfer free'); const d = r.getByPlaceholder('Choose a date'); await typeDate(page, d.nth(0), S.transfer.from); await typeDate(page, d.nth(1), S.transfer.to); }
  if (S.value) { await toggleCard('Value added', true); const r = cardRow('Value added'); const d = r.getByPlaceholder('Choose a date'); await typeDate(page, d.nth(0), S.value.from); await typeDate(page, d.nth(1), S.value.to);
    await r.getByPlaceholder(/Free spa/).fill(S.value.text); }
  if (S.remarks) await page.getByPlaceholder('Anything to note about this promotion').fill(S.remarks);
  await shot(page, 'PR-create-' + (S.code || S.name).replace(/\W+/g, '-'));
  if (process.env.PROBE !== '1') {
    api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(6000);
    const red = await page.evaluate(() => [...document.querySelectorAll('main *, [role=dialog] *, [role=alert] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 1 && e.innerText.length < 200).map(e => e.innerText.trim()));
    out.msgs = [...new Set(red)]; out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`);
    const p = api.find(a => a.m === 'POST' && /promotion/i.test(a.url) && a.status < 300); if (p) { try { const j = JSON.parse(p.res); out.id = j.id ?? j; } catch {} rec({ kind: 'promotion', id: out.id, name: S.name }); }
    out.body = (bodies.pop() || '').slice(0, 1500);
    if (!S.noApprove && out.id) for (const name of ['Submit for approval', 'Approve']) { api.length = 0; const b = vis(main().getByRole('button', { name, exact: true })); if (!(await b.count())) { out['no_' + name] = 1; continue; }
      await b.last().click(); await page.waitForTimeout(2000); const d = vis(page.getByRole('dialog')); if (await d.count()) { out['dlg_' + name] = clean(await d.last().innerText()).slice(0, 200); await vis(d.last().getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); }
      await page.waitForTimeout(4000); out['api_' + name] = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 150)}`); }
    await shot(page, 'PR-saved-' + (S.code || S.name).replace(/\W+/g, '-'));
  }
} catch (e) { out.error = String(e).slice(0, 500); await shot(page, 'PR-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 4000)); await browser.close();
