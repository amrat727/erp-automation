// READ ONLY: portal as AG-00832 -> /bookings/<ID>: status, buttons, documents. env ID TAG
import { chromium } from '@playwright/test';
const E = process.env; const SH = '../erp-automation/reports/Setup-Matrix-Validation/shots/';
const browser = await chromium.launch(); const ctx = await browser.newContext({ storageState: 'playwright/.auth/b2b.json', viewport: { width: 1500, height: 1000 }, baseURL: 'https://b2b.nexgenpilot.com' });
await ctx.route(/apiproxy|runasp/, r => { const q = r.request(); if (['POST','PUT','DELETE','PATCH'].includes(q.method()) && !/search|auth|login|token|behalf|impersonat|switch|act|render|preview|document/i.test(new URL(q.url()).pathname)) { console.log('BLOCKED', q.method(), new URL(q.url()).pathname); return r.abort(); } return r.continue(); });
const page = await ctx.newPage(); page.setDefaultTimeout(30000); const vis = l => l.filter({ visible: true }); const T = async l => (await (l || page.locator('body')).innerText()).replace(/[\s\u200b\u2060]+/g, ' ');
await page.goto('/'); await page.waitForTimeout(9000);
const d0 = vis(page.getByRole('dialog').filter({ hasText: 'Work as Another Agent' }));
if (!(await d0.count())) { await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500); await vis(page.getByText(/^Work as Another Agent/)).first().click(); await page.waitForTimeout(3000); }
const dl = vis(page.locator('[role=dialog]')).last(); const s = dl.locator('input').first(); if (await s.count()) { await s.fill('Blue Lagoon'); await page.waitForTimeout(2500); }
await vis(dl.getByText('AG-00832')).first().click(); await page.waitForTimeout(1500);
const go = vis(dl.getByRole('button', { name: /^(Continue|Start|Work as|Switch|Sign in)/ })).last(); if (await go.count()) await go.click(); await page.waitForTimeout(8000);
await page.goto('/bookings/' + E.ID); await page.waitForTimeout(9000);
const t = await T(); const i = t.indexOf('Back to My Account'); console.log('PAGE', t.slice(i + 18, i + 2600));
console.log('BTNS', (await vis(page.locator('main button, main a')).evaluateAll(e => e.map(x => (x.innerText || x.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ')).filter(Boolean))).slice(0, 50).join(' | '));
await page.screenshot({ path: SH + (E.TAG || 'R-b2b-booking') + '.png', fullPage: true });
const docs = vis(page.getByRole('button', { name: /Voucher|Documents|Invoice/i })); if (await docs.count()) { await docs.first().click(); await page.waitForTimeout(3000); console.log('DOCS', (await T(vis(page.locator('[role=menu],[role=dialog]')).last()).catch(() => '')).slice(0, 800)); await page.screenshot({ path: SH + (E.TAG || 'R-b2b-booking') + '-docs.png' }); }
await browser.close();
