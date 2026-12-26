// Fork 2 (R rows): portal as AG-00832 -> Al Ras Heritage Inn IN..OUT 2 adults -> room ROOM. MODE explore (no booking) | pay (books from credit line).
// env: IN OUT ROOM(regex) TAG GUESTS="Mr:Arjun:Kapoor,Mrs:Neha:Kapoor" EMAIL MOBILE REF
import { chromium } from '@playwright/test'; import fs from 'fs';
const E = process.env; const MODE = E.MODE || 'explore'; const HOTEL = 'Al Ras Heritage Inn'; const TAG = E.TAG || 'R'; const SH = '../erp-automation/reports/Setup-Matrix-Validation/shots/';
const browser = await chromium.launch(); const ctx = await browser.newContext({ storageState: 'playwright/.auth/b2b.json', viewport: { width: 1500, height: 1000 }, baseURL: 'https://b2b.nexgenpilot.com' });
if (MODE !== 'pay') await ctx.route('**/*', r => { const q = r.request(); if (['POST','PUT','DELETE'].includes(q.method()) && /checkout|payment|account-charge|book/i.test(new URL(q.url()).pathname) && !/checkout\/terms|search/.test(q.url())) { console.log('BLOCKED', q.url()); return r.abort(); } return r.continue(); });
const page = await ctx.newPage(); page.setDefaultTimeout(30000); const calls = [];
page.on('response', async r => { const q = r.request(); if (['POST','PUT'].includes(q.method()) && /checkout|book|payment|account-charge|hold|availability|details/i.test(r.url()) && !/hotel\/search/.test(r.url())) { const t = (await r.text().catch(()=>'')).slice(0, 700); calls.push(`${r.status()} ${q.method()} ${new URL(r.url()).pathname} => ${t}`); console.log('CALL', r.status(), q.method(), new URL(r.url()).pathname, '=>', t.slice(0, 400)); } });
const vis = l => l.filter({ visible: true }); const T = async (l) => ((await (l || page.locator('body')).innerText()).replace(/[\s\u2060\u200b]+/g, ' '));
const out = { MODE, IN: E.IN, OUT: E.OUT, ROOM: E.ROOM };
try {
  await page.goto('/'); await page.waitForTimeout(9000);
  const d0 = vis(page.getByRole('dialog').filter({ hasText: 'Work as Another Agent' }));
  if (!(await d0.count())) { await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500); await vis(page.getByText(/^Work as Another Agent/)).first().click(); await page.waitForTimeout(3000); }
  const dlg = vis(page.locator('[role=dialog]')).last(); const s = dlg.locator('input').first(); if (await s.count()) { await s.fill('Blue Lagoon'); await page.waitForTimeout(2500); }
  await vis(dlg.getByText('AG-00832')).first().click(); await page.waitForTimeout(1500);
  const go = vis(dlg.getByRole('button', { name: /^(Continue|Start|Work as|Switch|Sign in)/ })).last(); if (await go.count()) await go.click(); await page.waitForTimeout(8000);
  const auth = JSON.parse(await page.evaluate(()=>localStorage.getItem('pb.auth'))||'{}'); if (auth.agentId !== 832) throw Error('guard: not 832 ' + auth.agentId);
  out.creditBefore = (await T()).match(/Credit \$ ?([\d,.]+)/)?.[1];
  await page.goto('/search/hotel', { timeout: 120000 }); const box = page.getByPlaceholder('Search city'); await box.waitFor({ timeout: 90000 }); await page.waitForTimeout(1000);
  await box.click(); await box.fill(''); await box.pressSequentially('Dubai', { delay: 60 }); await page.getByRole('option', { name: /^Dubai\b/ }).first().click();
  await page.getByPlaceholder('Check-in – Check-out').click();
  for (const x of [E.IN, E.OUT]) { const [y, m, d] = x.split('-').map(Number); const day = page.locator(`[role=gridcell][data-timestamp="${new Date(y, m - 1, d).getTime()}"]`); for (let i = 0; i < 14 && !(await day.isVisible().catch(() => false)); i++) await page.getByRole('button', { name: /next month/i }).click(); await day.click(); await page.waitForTimeout(300); }
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: /^Search hotels$/i }).click();
  const found = await page.getByText(HOTEL, { exact: true }).first().waitFor({ timeout: 120000 }).then(() => true).catch(() => false); out.hotelShown = found;
  if (!found) { await page.screenshot({ path: SH + TAG + '-search.png' }); throw Error('hotel not shown'); }
  await page.waitForTimeout(2500);
  const card = page.locator('div').filter({ hasText: HOTEL }).filter({ has: page.getByRole('button', { name: /See \d+ rooms?/i }) }).last();
  out.card = (await card.innerText()).replace(/\s+/g, ' ').slice(0, 400);
  await card.getByRole('button', { name: /See \d+ rooms?/i }).click(); await page.waitForTimeout(3500);
  const rows = page.locator('xpath=//*[.//button[normalize-space(.)="Book" or normalize-space(.)="Request" or contains(normalize-space(.),"Request")]]');
  const t = await T(); const i = t.indexOf('Superior Room') >= 0 ? Math.min(...['Superior Room', 'Deluxe Creek View Room'].map(n => t.indexOf(n)).filter(v => v >= 0)) : 0; out.rooms = t.slice(i, i + 1500);
  await page.screenshot({ path: SH + TAG + '-rooms.png', fullPage: false });
  if (E.ROOM) {
    const want = new RegExp(E.ROOM); const cand = page.locator('xpath=//*[.//button[normalize-space(.)="Book"]]').filter({ hasText: want });
    const n = await cand.count(); let row = null; for (let k = n - 1; k >= 0; k--) { const r = cand.nth(k); if ((await r.getByRole('button', { name: 'Book', exact: true }).count()) === 1) { row = r; break; } }
    if (!row) throw Error('no single Book row for ' + E.ROOM);
    out.row = (await row.innerText()).replace(/[\s\u2060]+/g, ' ').slice(0, 400); await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: SH + TAG + '-row.png' });
    await row.getByRole('button', { name: 'Book', exact: true }).click(); await page.waitForURL(/\/checkout/, { timeout: 90000 }); await page.waitForTimeout(6000);
    out.checkout = (await T()).replace(/^.*?(Checkout)/, '$1').slice(0, 1500); await page.screenshot({ path: SH + TAG + '-checkout.png', fullPage: true });
    if (MODE === 'pay') {
      const G = (E.GUESTS || 'Mr:Arjun:Kapoor,Mrs:Neha:Kapoor').split(',').map(x => x.split(':'));
      const titles = page.getByRole('combobox', { name: /^Title/i }); for (let k = 0; k < await titles.count() && k < G.length; k++) { await titles.nth(k).click(); await page.waitForTimeout(500); await page.getByRole('option', { name: G[k][0], exact: true }).click(); await page.waitForTimeout(300); }
      const firsts = page.getByLabel(/^First name/), lasts = page.getByLabel(/^Last name/); for (let k = 0; k < await firsts.count() && k < G.length; k++) { await firsts.nth(k).fill(G[k][1]); await lasts.nth(k).fill(G[k][2]); }
      await page.getByLabel(/^Email/).first().fill(E.EMAIL || 'arjun.kapoor@example.com'); await page.getByLabel(/^Mobile/).first().fill(E.MOBILE || '9819023471');
      const ref = page.getByPlaceholder(/Your reference/).first(); if (await ref.count()) await ref.fill(E.REF || 'KAPOOR-MAR27');
      await page.getByRole('checkbox', { name: 'I accept the booking terms' }).filter({ visible: true }).first().check();
      await page.getByRole('button', { name: /^(Pay|Request|Confirm|Book)\b/i }).last().click(); await page.waitForTimeout(4000);
      out.afterPayClick = (await T()).slice(0, 800);
      const fromCredit = page.getByRole('button', { name: /from credit line/i });
      if (await fromCredit.isVisible().catch(() => false) || await fromCredit.waitFor({ timeout: 60000 }).then(() => true).catch(() => false)) { out.payStep = (await T()).replace(/^.*?(Payment method)/, '$1').slice(0, 500); await fromCredit.click(); }
      await page.waitForTimeout(15000); const c = await T(); out.done = c.slice(0, 1500); out.confNo = c.match(/P[HXT]\d{6}-[A-Z0-9]{6}/)?.[0];
      await page.screenshot({ path: SH + TAG + '-done.png', fullPage: true });
    }
  }
} catch (e) { out.error = String(e).slice(0, 300); await page.screenshot({ path: SH + TAG + '-error.png', fullPage: true }).catch(() => {}); }
out.calls = calls; fs.mkdirSync('scratch/mx27/out', { recursive: true }); fs.writeFileSync(`scratch/mx27/out/${TAG}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, calls: undefined, checkout: out.checkout?.slice(0, 600), done: out.done?.slice(0, 600) }, null, 1).slice(0, 4000)); await browser.close();
