// Supplier 602 > Products > Desert Safari > Add Desert Safari.
// PROBE=1 (saves blocked): wrong inputs (empty, capacity 0 / -2, overlapping age bands, name 151). Otherwise WRITE: create the realistic product.
import { session, shot, clean, toast, rec } from './lib.mjs';
import fs from 'fs';
const PROBE = process.env.PROBE === '1';
const { browser, page, log, api } = await session({ allowWrites: !PROBE }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const field = (label, tag = 'input') => vis(page.locator(`xpath=//main//*[normalize-space(text())="${label}"]/following::${tag}[1]`)).first();
const out = {};
async function openForm() { await page.goto('/suppliers/602/products'); await page.waitForTimeout(10000);
  await vis(page.locator('button[aria-label^="Product type:"]')).first().click(); await page.waitForTimeout(1200);
  await vis(page.locator('[role=menuitem], [role=option]')).filter({ hasText: /^Desert Safari/ }).first().click(); await page.waitForTimeout(3500);
  await vis(page.getByRole('button', { name: /^Add Desert Safari/ })).last().click(); await page.waitForTimeout(5000);
  out.unsavedOnOpen = await vis(page.getByText('Unsaved changes')).count(); }
async function opts(input) { await input.click(); await page.waitForTimeout(1200); const o = await vis(page.getByRole('option')).allInnerTexts(); await page.keyboard.press('Escape'); return o; }
async function choose(input, re) { await input.click(); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: re }).first().click(); await page.waitForTimeout(400); }
async function base(name = 'Evening Desert Safari with BBQ Dinner') { await page.getByPlaceholder('Enter a product name').fill(name);
  const city = page.getByPlaceholder('Search cities').last(); await city.click(); await city.fill('Dubai'); await page.waitForTimeout(1500); await vis(page.getByRole('option')).filter({ hasText: /^Dubai/ }).first().click(); }
async function create() { await vis(page.getByRole('button', { name: 'Create Product' })).last().click(); await page.waitForTimeout(3500);
  return [...new Set((await vis(page.locator('.Mui-error, .MuiFormHelperText-root, [role=alert], .MuiAlert-message, [class*=error]')).allInnerTexts()).map(clean).filter(Boolean))].slice(0, 12); }
try {
  if (PROBE) {
    const C = { empty: async () => {}, 'capacity-0': async () => { await base(); await field('Max capacity').fill('0'); }, 'capacity-minus': async () => { await base(); await field('Max capacity').fill('-2'); },
      'bands-gap': async () => { await base(); await page.locator('input[aria-label="Child to"]').fill('10'); },
      'adult-to-150': async () => { await base(); await page.locator('input[aria-label="Adult to"]').fill('150'); },
      'name-151': async () => { await base('Evening Desert Safari with BBQ Dinner, Camel Ride, Sand-boarding, Henna, Tanoura and Fire Shows at the Al Awir Camp - Shared 4x4 Land Cruiser'.padEnd(151, 'x').slice(0, 151)); } };
    for (const [id, f] of Object.entries(C)) { if (process.env.ONLY && !new RegExp(process.env.ONLY).test(id)) continue; log.length = 0; await openForm(); if (id === 'empty' && !process.env.ONLY) { out.serviceOn = await opts(field('Service on')); out.serviceBy = await opts(field('Service by')); out.sellAs = await opts(page.locator('input[value="Standalone and in packages"]')); }
      await f(); const m = await create(); const red = await page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.length < 160).map(e => e.innerText.trim())); out[id] = { msgs: [...m, ...red], tried: log.filter(l => /BLOCKED (POST|PUT)/.test(l) && !/ai\/history/.test(l)).map(l => l.slice(0, 250)) }; await shot(page, 'p1-' + id, false); console.log(id.padEnd(16), JSON.stringify(out[id]).slice(0, 300)); }
  } else {
    await openForm(); await base();
    await choose(field('Service on'), new RegExp(process.env.SERVICE_ON || '^Service$')); await choose(field('Service by'), /^Pax$/); await field('Max capacity').fill('6');
    await page.locator('input[aria-label="Child to"]').fill('11');
    const ed = vis(main().locator('[contenteditable=true]')).first(); await ed.click();
    await page.keyboard.insertText('Shared evening desert safari from Dubai hotels in a 4x4 Land Cruiser (up to 6 guests per vehicle). Pick-up 15:00-15:30, dune driving in the Al Awir dunes, sunset photo stop, camel ride, sand-boarding and henna at the camp, BBQ dinner with vegetarian options, soft drinks, tea and coffee, tanoura and fire shows. Drop-off at the hotel around 21:30.');
    await field('Remarks', 'textarea').fill('Not suitable for pregnant guests, infants under 2 years in the dune drive, or guests with back or heart conditions. Child seats on request.').catch(() => out.noRemarks = true);
    await field('Policies', 'textarea').fill('Free cancellation up to 24 hours before pick-up; 100% charge within 24 hours or for no-show.').catch(() => out.noPolicies = true);
    await shot(page, 'p1-product-filled'); out.msgs = await create(); await page.waitForTimeout(3000); out.toast = await toast(page);
    out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.req.slice(0, 300)} => ${a.res.slice(0, 300)}`);
    const p = api.find(a => a.m === 'POST' && /products/.test(a.url) && a.status < 300); if (p) { try { out.productId = JSON.parse(p.res).id; } catch { } rec({ kind: 'product', id: out.productId, supplier: 602, name: 'Evening Desert Safari with BBQ Dinner' }); }
    out.after = clean(await main().innerText()).split('Rate Check').pop().slice(0, 1500); await shot(page, 'p1-product-after');
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p1-error'); }
fs.writeFileSync(`scratch/con23/p1-${PROBE ? 'probe' : 'write'}.json`, JSON.stringify(out, null, 1)); if (!PROBE) console.log(JSON.stringify(out, null, 1).slice(0, 4000)); else console.log(JSON.stringify({ serviceOn: out.serviceOn, serviceBy: out.serviceBy, sellAs: out.sellAs, unsaved: out.unsavedOnOpen, err: out.error }));
await browser.close();
