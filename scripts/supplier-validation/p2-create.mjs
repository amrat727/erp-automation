// WRITE (DMC, user OK 23 Dec "Run the 5 missing pieces then Contracts"): create ONE realistic supplier through the Add Supplier screen.
import { session, shot, clean, rec, toast } from './lib.mjs';
import fs from 'fs';
const vis = l => l.filter({ visible: true });
const S = { name: 'Al Wasl Desert Adventures LLC', city: /^Dubai — Dubai/, currency: /UAE Dirham/, branch: 'Dubai Head Office', dept: 'Ground Handling',
  due: 'Days after invoice', days: '21', advType: 'Percentage', adv: '20', advDue: '7', products: ['Desert Safari', 'Dhow Cruise', 'City Tour', 'Dinner Cruise'] };
const { browser, page, log, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1300 });
async function pickCombo(input, q, re) { await input.click(); if (q) await input.fill(q); await page.waitForTimeout(1500);
  await vis(page.getByRole('option')).filter({ hasText: re }).first().click(); await page.waitForTimeout(400); }
const out = {};
try {
  await page.goto('/suppliers/new'); await page.getByPlaceholder('Supplier trading name').waitFor({ timeout: 90000 }); await page.waitForTimeout(1500);
  await page.getByPlaceholder('Supplier trading name').fill(S.name);
  await pickCombo(page.getByPlaceholder('Search cities'), 'Dubai', S.city);
  await pickCombo(page.getByPlaceholder('Select a currency'), '', S.currency);
  await pickCombo(page.getByPlaceholder('Select a branch'), '', new RegExp('^' + S.branch));
  await pickCombo(page.getByPlaceholder('Select a department'), '', new RegExp('^' + S.dept));
  const nums = vis(page.locator('main input[type=number]'));
  await nums.nth(0).fill(S.days); await nums.nth(1).fill(S.adv); await nums.nth(2).fill(S.advDue);
  for (const p of S.products) await page.locator(`[role=checkbox][aria-label="${p}"]`).click();
  out.before = clean(await vis(page.locator('main')).last().innerText()).slice(0, 1500); await shot(page, 'p2-filled');
  await vis(page.getByRole('button', { name: 'Save', exact: true })).first().click();
  for (let i = 0; i < 30 && /\/new$/.test(page.url()); i++) await page.waitForTimeout(1000);
  await page.waitForTimeout(5000); out.toast = await toast(page); out.url = page.url();
  out.after = clean(await vis(page.locator('main')).last().innerText()).slice(-2500); await shot(page, 'p2-after');
  const post = api.find(a => a.m === 'POST' && /suppliers/.test(a.url));
  out.post = post; const id = (() => { try { return JSON.parse(post.res).id; } catch { return +(page.url().match(/suppliers\/(\d+)/) || [])[1]; } })();
  out.id = id; rec({ kind: 'supplier', id, name: S.name, note: 'created through Add Supplier (On hold)' });
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p2-error'); }
out.api = api; fs.writeFileSync('scratch/sup23/p2.json', JSON.stringify(out, null, 1));
console.log(out.error || '', 'id', out.id, out.url, '|', out.toast); console.log(api.map(a => `${a.m} ${a.url} ${a.status}`).join('\n'));
await browser.close();
