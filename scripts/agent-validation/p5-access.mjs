// Agent ID > Access > Edit: switch on the products an Indian leisure agent sells, set markets, keep portal sign-in OFF; Save.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832; const SAVE = process.env.SAVE !== '0';
const PRODUCTS = (process.env.PRODUCTS || 'Hotel|Resort|UAE Tourist Visa|City Tour|Desert Safari|Theme Park|Attraction Ticket|Dhow Cruise|Private Transfer|Shared Transfer').split('|');
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true });
const out = { saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 600)}`); });
const main = () => vis(page.locator('main')).last();
try {
  await page.goto(`/agents/${ID}/access`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(3000);
  for (const p of PRODUCTS) { const cb = main().locator('[role=checkbox][aria-label="' + p + '"]').first(); if (!(await cb.count())) { (out.notFound ||= []).push(p); continue; } if ((await cb.getAttribute('aria-checked')) !== 'true') await cb.click(); await page.waitForTimeout(300); }
  const t1 = clean(await main().innerText()); out.productsLine = (t1.match(/Products\n\d+ of \d+ on/) || [''])[0];
  const mk = main().getByPlaceholder('Select markets').first(); await mk.click(); await page.waitForTimeout(1500); out.marketOptions = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 20);
  const want = process.env.MARKET || 'India'; const mo = vis(page.getByRole('option')).filter({ hasText: new RegExp(want) }).first(); if (await mo.count()) await mo.click(); else out.marketMissing = want; await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  const am = main().getByPlaceholder('Select allotment markets').first(); await am.click(); await page.waitForTimeout(1500); out.allotOptions = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 20);
  const ao = vis(page.getByRole('option')).filter({ hasText: new RegExp(want) }).first(); if (await ao.count()) await ao.click(); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  out.signIn = await main().getByText('Allow sign-in').first().locator('xpath=following::input[@type="checkbox"][1]').isChecked(); if (out.signIn) throw Error('Allow sign-in got switched on - stop');
  await shot(page, 'p5-access-filled');
  if (SAVE) { await vis(main().getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(6000); }
  out.errors = (await vis(page.locator('.Mui-error, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean);
  const t = clean(await main().innerText()); const i = t.indexOf('Products\n'); out.after = t.slice(i, i + 1600); await shot(page, 'p5-access-after');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p5-error'); }
fs.writeFileSync('scratch/agt23/p5.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 6000));
await browser.close();
