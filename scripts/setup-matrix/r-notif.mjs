import { chromium } from '@playwright/test';
const SH = '../erp-automation/reports/Setup-Matrix-Validation/shots/';
const browser = await chromium.launch(); const ctx = await browser.newContext({ storageState: 'playwright/.auth/b2b.json', viewport: { width: 1500, height: 1000 }, baseURL: 'https://b2b.nexgenpilot.com' });
await ctx.route(/apiproxy|runasp/, r => { const q = r.request(); if (['POST','PUT','DELETE','PATCH'].includes(q.method()) && !/search|auth|login|token|behalf|impersonat|switch|act/i.test(new URL(q.url()).pathname)) return r.abort(); return r.continue(); });
const page = await ctx.newPage(); page.setDefaultTimeout(30000); const vis = l => l.filter({ visible: true }); const T = async l => (await (l || page.locator('body')).innerText()).replace(/[\s\u200b\u2060]+/g, ' ');
await page.goto('/'); await page.waitForTimeout(9000);
const d0 = vis(page.getByRole('dialog').filter({ hasText: 'Work as Another Agent' }));
if (!(await d0.count())) { await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500); await vis(page.getByText(/^Work as Another Agent/)).first().click(); await page.waitForTimeout(3000); }
const dl = vis(page.locator('[role=dialog]')).last(); const s = dl.locator('input').first(); if (await s.count()) { await s.fill('Blue Lagoon'); await page.waitForTimeout(2500); }
await vis(dl.getByText('AG-00832')).first().click(); await page.waitForTimeout(1500);
const go = vis(dl.getByRole('button', { name: /^(Continue|Start|Work as|Switch|Sign in)/ })).last(); if (await go.count()) await go.click(); await page.waitForTimeout(8000);
const bell = vis(page.getByRole('button', { name: /notification/i })).first(); console.log('bell', await bell.count());
await (await bell.count() ? bell : vis(page.locator('header button')).nth(6)).click(); await page.waitForTimeout(3000);
const p = vis(page.locator('[role=dialog],[role=menu],[role=presentation] .MuiPaper-root, .MuiPopover-paper, .MuiDrawer-paper')).last();
await vis(page.getByText('View all', { exact: true })).last().click(); await page.waitForTimeout(6000); for (let i = 0; i < 8; i++) { const more = vis(page.getByRole('button', { name: /Load more|Show more|Older/i })); if (await more.count()) { await more.first().click(); await page.waitForTimeout(2500); } else { await page.mouse.wheel(0, 4000); await page.waitForTimeout(1500); } } const all = await T(); const items = all.split(/(?=Booking |Charged |Refund|Credit |On request|Request|Supplier|Cancel)/).filter(x => /00084[9]|00085[0-5]|849|850|851|853|855/.test(x)); console.log(items.map(x => x.slice(0, 220)).join('\n')); await page.screenshot({ path: SH + 'R2-b2b-notifications.png', fullPage: true });
await browser.close();
