// G41: portal as AG-00832 -> booking 848 (Rohan Mehta) -> Cancel booking (free until 19 Jan 2027)
import { chromium } from '@playwright/test';
const SH='../erp-automation/reports/Setup-Matrix-Validation/shots/';
const browser = await chromium.launch(); const ctx = await browser.newContext({ storageState: 'playwright/.auth/b2b.json', viewport: { width: 1500, height: 950 }, baseURL: 'https://b2b.nexgenpilot.com' });
const page = await ctx.newPage(); page.setDefaultTimeout(30000);
page.on('response', async r => { const q = r.request(); if (['POST','PUT','DELETE'].includes(q.method()) && /cancel/.test(r.url())) console.log('CALL', r.status(), q.method(), new URL(r.url()).pathname, '=>', (await r.text().catch(() => '')).slice(0, 700)); });
const vis = l => l.filter({ visible: true }); const T = async l => (await (l || page.locator('body')).innerText()).replace(/[\s\u200b\u2060]+/g, ' ');
await page.goto('/'); await page.waitForTimeout(9000);
const d0 = vis(page.getByRole('dialog').filter({ hasText: 'Work as Another Agent' }));
if (!(await d0.count())) { await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500); await vis(page.getByText(/^Work as Another Agent/)).first().click(); await page.waitForTimeout(3000); }
const dl = vis(page.locator('[role=dialog]')).last(); const s = dl.locator('input').first(); if (await s.count()) { await s.fill('Blue Lagoon'); await page.waitForTimeout(2500); }
await vis(dl.getByText('AG-00832')).first().click(); await page.waitForTimeout(1500);
const go = vis(dl.getByRole('button', { name: /^(Continue|Start|Work as|Switch|Sign in)/ })).last(); if (await go.count()) await go.click(); await page.waitForTimeout(8000);
const auth = JSON.parse(await page.evaluate(()=>localStorage.getItem('pb.auth'))||'{}'); if (auth.agentId !== 832) { console.log('guard: not 832'); process.exit(1); }
await page.goto('/bookings/850'); await page.getByText(/Iyer/).first().waitFor({ timeout: 40000 }).catch(()=>{}); await page.waitForTimeout(3000);
const b = await T(); if (!/Iyer/.test(b) || !/Al Ras/.test(b)) { console.log('guard: wrong booking', b.slice(0,300)); process.exit(1); }
console.log('## credit before:', b.match(/Credit (USD|\$) ?([\d,.]+)/)?.[0]);
await page.getByRole('button', { name: /^Cancel$/ }).first().click(); await page.waitForTimeout(3000);
const dlg = page.locator('[role=dialog]').last(); console.log('## dialog:', (await T(dlg)).slice(0, 900));
await page.screenshot({ path: SH + 'R3-b2b-cancel-850-dialog.png' });
const cb = dlg.getByRole('checkbox'); if (await cb.count()) await cb.first().check();
const btn = dlg.getByRole('button', { name: /cancel/i }).filter({ hasNotText: /^(Keep|Back|Close)/i }).last(); console.log('## clicking:', await btn.innerText());
await btn.click(); await page.waitForTimeout(9000);
await page.reload(); await page.waitForTimeout(8000); const a = await T(); console.log('## after:', a.slice(0, 1500));
await page.screenshot({ path: SH + 'R3-b2b-cancel-850-after.png', fullPage: true }); await browser.close();
