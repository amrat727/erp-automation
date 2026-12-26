// R7: B2B search open as AG-00832 (Deluxe shown) -> block Deluxe in ERP (child script) -> press Book on the open page and try to pay.
import { chromium } from '@playwright/test'; import { execSync } from 'child_process'; import fs from 'fs';
const SH = '../erp-automation/reports/Setup-Matrix-Validation/shots/'; const IN = process.env.IN || '2027-03-05', OUT = process.env.OUT || '2027-03-07';
const browser = await chromium.launch(); const ctx = await browser.newContext({ storageState: 'playwright/.auth/b2b.json', viewport: { width: 1500, height: 1000 }, baseURL: 'https://b2b.nexgenpilot.com' });
const page = await ctx.newPage(); page.setDefaultTimeout(30000); const calls = []; const vis = l => l.filter({ visible: true }); const T = async l => ((await (l || page.locator('body')).innerText()).replace(/[\s\u2060\u200b]+/g, ' '));
page.on('response', async r => { const q = r.request(); if (['POST','PUT'].includes(q.method()) && /checkout|book|payment|account-charge/i.test(r.url()) && !/hotel\/search/.test(r.url())) calls.push(`${r.status()} ${q.method()} ${new URL(r.url()).pathname} => ${(await r.text().catch(()=>'')).slice(0, 600)}`); });
const out = {};
try {
  await page.goto('/'); await page.waitForTimeout(9000);
  const d0 = vis(page.getByRole('dialog').filter({ hasText: 'Work as Another Agent' }));
  if (!(await d0.count())) { await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500); await vis(page.getByText(/^Work as Another Agent/)).first().click(); await page.waitForTimeout(3000); }
  const dlg = vis(page.locator('[role=dialog]')).last(); const s = dlg.locator('input').first(); if (await s.count()) { await s.fill('Blue Lagoon'); await page.waitForTimeout(2500); }
  await vis(dlg.getByText('AG-00832')).first().click(); await page.waitForTimeout(1500);
  const go = vis(dlg.getByRole('button', { name: /^(Continue|Start|Work as|Switch|Sign in)/ })).last(); if (await go.count()) await go.click(); await page.waitForTimeout(8000);
  const auth = JSON.parse(await page.evaluate(()=>localStorage.getItem('pb.auth'))||'{}'); if (auth.agentId !== 832) throw Error('guard: not 832');
  await page.goto('/search/hotel', { timeout: 120000 }); const box = page.getByPlaceholder('Search city'); await box.waitFor({ timeout: 90000 }); await page.waitForTimeout(1000);
  await box.click(); await box.fill(''); await box.pressSequentially('Dubai', { delay: 60 }); await page.getByRole('option', { name: /^Dubai\b/ }).first().click();
  await page.getByPlaceholder('Check-in – Check-out').click();
  for (const x of [IN, OUT]) { const [y, m, d] = x.split('-').map(Number); const day = page.locator(`[role=gridcell][data-timestamp="${new Date(y, m - 1, d).getTime()}"]`); for (let i = 0; i < 14 && !(await day.isVisible().catch(() => false)); i++) await page.getByRole('button', { name: /next month/i }).click(); await day.click(); await page.waitForTimeout(300); }
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: /^Search hotels$/i }).click();
  await page.getByText('Al Ras Heritage Inn', { exact: true }).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2500);
  const card = page.locator('div').filter({ hasText: 'Al Ras Heritage Inn' }).filter({ has: page.getByRole('button', { name: /See \d+ rooms?/i }) }).last();
  await card.getByRole('button', { name: /See \d+ rooms?/i }).click(); await page.waitForTimeout(3500);
  const cand = page.locator('xpath=//*[.//button[normalize-space(.)="Book"]]').filter({ hasText: /Deluxe Creek View/ }); let row = null;
  for (let k = (await cand.count()) - 1; k >= 0; k--) { const r = cand.nth(k); if ((await r.getByRole('button', { name: 'Book', exact: true }).count()) === 1) { row = r; break; } }
  out.rowBefore = (await row.innerText()).replace(/\s+/g, ' ').slice(0, 300); await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: SH + 'R7-b2b-before-block.png' });
  out.block = execSync('node scripts/setup-matrix/r-allot-row.mjs', { cwd: '../erp-automation', env: { ...process.env, ROOM: 'Deluxe Creek View Room', FROM: process.env.BFROM || '05 Mar 2027', TO: process.env.BTO || '06 Mar 2027', UNITS: '3', SALE: 'Stop sale', TAG: 'R7-block' }, encoding: 'utf8', timeout: 400000 }).slice(0, 1500);
  await row.getByRole('button', { name: 'Book', exact: true }).click(); await page.waitForTimeout(8000);
  out.afterBook = (await T()).slice(0, 1200); await page.screenshot({ path: SH + 'R7-b2b-after-book-click.png', fullPage: true });
  if (/\/checkout/.test(page.url())) {
    const G = [['Mr', 'Deepak', 'Menon'], ['Mrs', 'Shalini', 'Menon']];
    const titles = page.getByRole('combobox', { name: /^Title/i }); for (let k = 0; k < await titles.count() && k < 2; k++) { await titles.nth(k).click(); await page.waitForTimeout(500); await page.getByRole('option', { name: G[k][0], exact: true }).click(); await page.waitForTimeout(300); }
    const firsts = page.getByLabel(/^First name/), lasts = page.getByLabel(/^Last name/); for (let k = 0; k < await firsts.count() && k < 2; k++) { await firsts.nth(k).fill(G[k][1]); await lasts.nth(k).fill(G[k][2]); }
    await page.getByLabel(/^Email/).first().fill('deepak.menon@example.com'); await page.getByLabel(/^Mobile/).first().fill('9822045163');
    await page.getByRole('checkbox', { name: 'I accept the booking terms' }).filter({ visible: true }).first().check();
    await page.getByRole('button', { name: /^(Pay|Request|Confirm|Book)\b/i }).last().click(); await page.waitForTimeout(6000);
    out.afterPay1 = (await T()).slice(0, 1200); await page.screenshot({ path: SH + 'R7-b2b-after-continue.png', fullPage: true });
    const fromCredit = page.getByRole('button', { name: /from credit line/i });
    if (await fromCredit.waitFor({ timeout: 40000 }).then(() => true).catch(() => false)) { await fromCredit.click(); await page.waitForTimeout(15000); }
    out.final = (await T()).slice(0, 1500); out.confNo = out.final.match(/P[HXT]\d{6}-[A-Z0-9]{6}/)?.[0]; await page.screenshot({ path: SH + 'R7-b2b-final.png', fullPage: true });
  }
} catch (e) { out.error = String(e).slice(0, 400); await page.screenshot({ path: SH + 'R7-error.png', fullPage: true }).catch(() => {}); }
out.calls = calls; fs.writeFileSync('scratch/mx27/out/R7.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify({ ...out, calls: calls.map(c => c.slice(0, 300)) }, null, 1).slice(0, 5000)); await browser.close();
