// WRITE (DMC, user 27 Dec "Now start this testing"): create the matrix hotel through the Add Supplier screen.
import { session, shot, clean, rec, toast } from './lib.mjs';
import fs from 'fs';
const vis = l => l.filter({ visible: true });
const S = { name: 'Al Ras Heritage Inn', city: /^Dubai/, currency: /UAE Dirham/, days: '30', adv: '0', advDue: '0', products: ['Hotel'] };
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1300 });
async function pickCombo(input, q, re) { await input.click(); if (q) await input.fill(q); await page.waitForTimeout(1500);
  const o = vis(page.getByRole('option')); const all = await o.allInnerTexts(); const m = re ? o.filter({ hasText: re }) : o; await (await m.count() ? m : o).first().click(); await page.waitForTimeout(400); return all.slice(0, 12); }
const out = {};
try {
  await page.goto('/suppliers/new'); await page.getByPlaceholder('Supplier trading name').waitFor({ timeout: 90000 }); await page.waitForTimeout(1500);
  await page.getByPlaceholder('Supplier trading name').fill(S.name);
  out.city = await pickCombo(page.getByPlaceholder('Search cities'), 'Dubai', S.city);
  out.cur = await pickCombo(page.getByPlaceholder('Select a currency'), '', S.currency);
  out.branch = await pickCombo(page.getByPlaceholder('Select a branch'), '', /Dubai/);
  out.dept = await pickCombo(page.getByPlaceholder('Select a department'), '', /Hotel|Accommodation|Contract/);
  const nums = vis(page.locator('main input[type=number]')); const n = await nums.count(); out.nums = n;
  if (n > 0) await nums.nth(0).fill(S.days);
  for (const p of S.products) await page.locator(`[role=checkbox][aria-label="${p}"]`).click();
  await shot(page, 's1-filled');
  await vis(page.getByRole('button', { name: 'Save', exact: true })).first().click();
  for (let i = 0; i < 30 && /\/new$/.test(page.url()); i++) await page.waitForTimeout(1000);
  await page.waitForTimeout(5000); out.toast = await toast(page); out.url = page.url();
  out.after = clean(await vis(page.locator('main')).last().innerText()).slice(0, 1500); await shot(page, 's1-after');
  const post = api.find(a => a.m === 'POST' && /suppliers/.test(a.url));
  out.post = post && `${post.status} ${post.res.slice(0, 300)}`; const id = (() => { try { return JSON.parse(post.res).id; } catch { return +(page.url().match(/suppliers\/(\d+)/) || [])[1]; } })();
  out.id = id; if (id) rec({ kind: 'supplier', id, name: S.name, note: 'created through Add Supplier' });
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 's1-error'); }
fs.writeFileSync('scratch/mx27/s1.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await browser.close();
