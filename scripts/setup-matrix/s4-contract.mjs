// WRITE (own supplier 603): Products > Hotel > Contract > Add Contract through the screen.
// env: NAME CODE MARKET(All markets|GCC|...) VF VT PRIO PRICES="dlxS,dlxD,supS,supD" PROBE=1 (no save, dump cancel rows)
import { session, shot, clean, toast, typeDate, rec } from './lib.mjs';
import fs from 'fs';
const E = process.env; const PROBE = E.PROBE === '1';
const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: !PROBE }); await page.setViewportSize({ width: 1500, height: 1400 });
const main = () => vis(page.locator('main')).last();
const field = (label, tag = 'input') => vis(main().locator(`xpath=.//*[normalize-space(text())="${label}"]/following::${tag}[1]`)).first();
const bodies = []; page.on('request', q => { if (['POST', 'PUT'].includes(q.method()) && /contracts/.test(q.url())) bodies.push(q.postData() || ''); });
const out = { name: E.NAME };
try {
  await page.goto('/suppliers/603/products'); await page.waitForTimeout(10000);
  await vis(page.getByRole('tab', { name: 'Contract', exact: true })).last().click(); await page.waitForTimeout(5000);
  await vis(page.getByRole('button', { name: /^Add\s*Contract$/ })).last().click(); await page.waitForTimeout(6000);
  await page.getByPlaceholder('Enter a contract name').fill(E.NAME); await page.getByPlaceholder('Enter a short code').fill(E.CODE);
  await page.getByPlaceholder('Choose a base plan').click(); await page.waitForTimeout(1000); await vis(page.getByRole('option')).filter({ hasText: /^Bed and breakfast/ }).first().click(); await page.waitForTimeout(3000);
  const mk = field('Markets'); await mk.click(); await page.waitForTimeout(1000);
  if (E.MARKET && E.MARKET !== 'All markets') { await vis(page.getByRole('option')).filter({ hasText: new RegExp('^' + E.MARKET + '$') }).first().click(); await page.waitForTimeout(800);
    const allChip = vis(main().locator('.MuiChip-root').filter({ hasText: /^All markets$/ })); if (await allChip.count()) await allChip.first().locator('svg').last().click().catch(() => {}); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  out.marketsShown = clean(await field('Markets').locator('xpath=ancestor::div[contains(@class,"MuiAutocomplete-root") or contains(@class,"MuiInputBase-root")][1]').innerText().catch(() => ''));
  const cur = page.getByPlaceholder('Choose a currency'); await cur.click(); await page.waitForTimeout(1000); await vis(page.getByRole('option')).filter({ hasText: /AED|UAE Dirham/ }).first().click();
  await field('Priority').fill(E.PRIO || '1');
  for (const [l, v] of [['Valid from', E.VF], ['Valid to', E.VT], ['Sell from', '27 Dec 2026'], ['Sell to', E.VT]]) await typeDate(page, field(l), v);
  await vis(page.getByRole('button', { name: 'Add Season' })).last().click(); await page.waitForTimeout(2500);
  const dlg = vis(page.getByRole('dialog')).last(); await dlg.getByPlaceholder('Enter a season name').fill(E.SEASON || 'Season 2027');
  const di = dlg.locator('input'); await typeDate(page, di.nth(1), E.VF); await typeDate(page, di.nth(2), E.VT);
  await vis(dlg.getByRole('button', { name: 'Add Season' })).last().click(); await page.waitForTimeout(2500);
  const tbl = vis(main().locator('xpath=.//*[normalize-space(text())="Prices"]/following::table[1]')).first();
  const P = (E.PRICES || '130,150,90,100').split(','); const pi = tbl.locator('input');
  for (let i = 0; i < 4; i++) { await pi.nth(i).click(); await pi.nth(i).fill(P[i]); await page.keyboard.press('Tab'); await page.waitForTimeout(200); }
  await typeDate(page, field('Check-in time'), '14:00').catch(async () => { await field('Check-in time').fill('14:00').catch(() => out.noCheckin = 1); });
  await typeDate(page, field('Check-out time'), '12:00').catch(async () => { await field('Check-out time').fill('12:00').catch(() => out.noCheckout = 1); });
  // child policy 0-2 free
  await vis(page.getByRole('button', { name: 'Add Child Policy' })).last().click(); await page.waitForTimeout(1500);
  const crow = vis(main().locator('xpath=.//*[normalize-space(text())="Child policy"]/following::tbody[1]/tr')).first();
  out.childRow = await crow.locator('input').evaluateAll(e => e.map(x => `${x.placeholder||x.getAttribute('aria-label')||x.name}[${x.type}]=${x.value}`));
  // cancellation: 3+ days free, within 3 days 100% of 1 night style -> one band 0-3 days 100%
  await vis(page.getByRole('button', { name: 'Add Cancellation Policy' })).last().click(); await page.waitForTimeout(1500);
  const cr = vis(main().locator('xpath=.//*[normalize-space(text())="Cancellation policy"]/following::tbody[1]/tr')).first();
  out.cancelRow = await cr.locator('input').evaluateAll(e => e.map(x => `${x.placeholder||x.getAttribute('aria-label')||x.name}[${x.type}]=${x.value}`));
  out.cancelHead = clean(await vis(main().locator('xpath=.//*[normalize-space(text())="Cancellation policy"]/following::thead[1]')).first().innerText().catch(() => ''));
  out.childHead = clean(await vis(main().locator('xpath=.//*[normalize-space(text())="Child policy"]/following::thead[1]')).first().innerText().catch(() => ''));
  if (!PROBE) {
    const cn = cr.locator('input[type=number]'); const n = await cn.count(); out.cancelNums = n;
    if (n >= 3) { await cn.nth(0).fill('0'); await cn.nth(1).fill('3'); await cn.nth(n - 1).fill('100'); }
    const ch = crow.locator('input[type=number]'); const m = await ch.count(); out.childNums = m; if (m >= 2) { await ch.nth(0).fill('0'); await ch.nth(1).fill('2'); }
    await page.getByPlaceholder('What the rates include').fill('Daily breakfast, Wi-Fi, daily housekeeping.').catch(() => {});
    await page.getByPlaceholder('Anything to note about this contract').fill('Net rates in AED per room per night including 5% VAT. Free cancellation until 3 days before arrival; within 3 days 100% of the stay.').catch(() => {});
    await shot(page, 's4-' + E.CODE + '-filled');
    api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(6000);
    const red = await page.evaluate(() => [...document.querySelectorAll('main *, [role=dialog] *, [role=alert] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 1 && e.innerText.length < 200).map(e => e.innerText.trim()));
    out.msgs = [...new Set(red)]; out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 300)}`);
    const p = api.find(a => /POST/.test(a.m) && /contract/i.test(a.url) && a.status < 300); if (p) { try { const j = JSON.parse(p.res); out.contractId = j.id ?? j; } catch { out.contractId = p.res.slice(0, 30); } rec({ kind: 'contract', id: out.contractId, name: E.NAME, market: E.MARKET }); }
    try { const b = JSON.parse(bodies.pop() || 'null'); out.body = b && { marketIds: b.marketIds, priority: b.priority, rates: (b.rates || []).map(r => `${r.supplierProductId}/${r.occupancyCode}=${r.costPrice}`), child: b.childPolicies, cancel: b.cancellationPolicies, checkIn: b.checkInTime }; } catch { }
    await shot(page, 's4-' + E.CODE + '-after');
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 's4-error'); }
console.log(JSON.stringify(out, null, 1).slice(0, 5000)); await browser.close();
