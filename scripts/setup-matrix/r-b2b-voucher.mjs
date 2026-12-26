// READ ONLY: portal as AG-00832 -> /bookings/<ID> -> Documents -> only "Service voucher" -> View; prints what the agent gets
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
import { chromium } from '@playwright/test';
const E = process.env; const SH = '../erp-automation/reports/Setup-Matrix-Validation/shots/';
const browser = await chromium.launch(); const ctx = await browser.newContext({ storageState: 'playwright/.auth/b2b.json', viewport: { width: 1500, height: 1000 }, baseURL: 'https://b2b.nexgenpilot.com' });
const renders = []; 
await ctx.route(/apiproxy|runasp/, r => { const q = r.request(); if (['POST','PUT','DELETE','PATCH'].includes(q.method()) && !/search|auth|login|token|behalf|impersonat|switch|act|render|preview|document/i.test(new URL(q.url()).pathname)) return r.abort(); return r.continue(); });
const page = await ctx.newPage(); page.setDefaultTimeout(30000); const vis = l => l.filter({ visible: true }); const T = async l => (await (l || page.locator('body')).innerText()).replace(/[\s\u200b\u2060]+/g, ' ');
page.on('response', async r => { if (/render|document/i.test(r.url()) && r.request().method() === 'POST') { const tx = await r.text().catch(() => ''); let info = tx.slice(0, 200); try { const j = JSON.parse(tx); info = (Array.isArray(j) ? j : [j]).map(x => x.type + ' ' + x.fileName + ' pdf' + (x.pdf || '').length).join(' ; '); if (process.env.SAVEPDF) (Array.isArray(j) ? j : [j]).forEach(x => x.pdf && require('fs').writeFileSync('scratch/mx27/out/' + x.type + '-' + process.env.ID + '.pdf', Buffer.from(x.pdf, 'base64'))); } catch {} renders.push(r.status() + ' ' + info); } });
await page.goto('/'); await page.waitForTimeout(9000);
const d0 = vis(page.getByRole('dialog').filter({ hasText: 'Work as Another Agent' }));
if (!(await d0.count())) { await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500); await vis(page.getByText(/^Work as Another Agent/)).first().click(); await page.waitForTimeout(3000); }
const dl = vis(page.locator('[role=dialog]')).last(); const s = dl.locator('input').first(); if (await s.count()) { await s.fill('Blue Lagoon'); await page.waitForTimeout(2500); }
await vis(dl.getByText('AG-00832')).first().click(); await page.waitForTimeout(1500);
const go = vis(dl.getByRole('button', { name: /^(Continue|Start|Work as|Switch|Sign in)/ })).last(); if (await go.count()) await go.click(); await page.waitForTimeout(8000);
await page.goto('/bookings/' + E.ID); await page.waitForTimeout(9000);
await vis(page.getByRole('button', { name: /^Documents$/i })).first().click(); await page.waitForTimeout(3000);
const d = vis(page.locator('[role=dialog]')).last();
const sel = d.getByText('Select all', { exact: true }); const boxes = d.getByRole('checkbox'); console.log('boxes', await boxes.count(), await boxes.evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.name || '') + '=' + x.checked)));
for (let k = 0; k < await boxes.count(); k++) { const b = boxes.nth(k); const lab = await b.evaluate(x => (x.closest('label')?.innerText || x.getAttribute('aria-label') || '').trim()); const want = /Service voucher/.test(lab); if ((await b.isChecked()) !== want && !/Select all/.test(lab)) await b.click({ force: true }); }
const opt = d.getByText('Service voucher', { exact: true }); if (!(await d.getByRole('checkbox').count())) await opt.click();
await page.waitForTimeout(800); console.log('DIALOG', (await T(d)).slice(0, 500));
const [pop] = await Promise.all([page.waitForEvent('popup', { timeout: 20000 }).catch(() => null), vis(d.getByRole('button', { name: /^View$/ })).last().click()]);
await page.waitForTimeout(8000); if (pop) { await pop.waitForTimeout(5000); console.log('POPUP', (await pop.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 1500)); await pop.screenshot({ path: SH + (E.TAG || 'R-voucher') + '.png', fullPage: true }).catch(() => {}); }
else { console.log('VIEW', (await T(vis(page.locator('[role=dialog]')).last())).slice(0, 1500)); await page.screenshot({ path: SH + (E.TAG || 'R-voucher') + '.png', fullPage: true }); }
console.log('RENDERS', renders.join('\n').slice(0, 2500)); await browser.close();
