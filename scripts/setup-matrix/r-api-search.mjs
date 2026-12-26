// READ ONLY (confirm only): switch to AG-00832 in the portal, then call the portal's own hotel search for several stays; prints Al Ras rooms with raw flags.
import { chromium } from '@playwright/test'; import fs from 'fs';
const STAYS = (process.env.STAYS || '2027-03-10:2027-03-12').split(',').map(x => x.split(':'));
const browser = await chromium.launch(); const ctx = await browser.newContext({ storageState: 'playwright/.auth/b2b.json', viewport: { width: 1400, height: 900 }, baseURL: 'https://b2b.nexgenpilot.com' });
await ctx.route(/apiproxy|runasp/, r => { const q = r.request(); if (['POST','PUT','DELETE','PATCH'].includes(q.method()) && !/search|auth|login|token|behalf|impersonat|switch|act/i.test(new URL(q.url()).pathname)) return r.abort(); return r.continue(); });
const page = await ctx.newPage(); page.setDefaultTimeout(30000); const vis = l => l.filter({ visible: true });
await page.goto('/'); await page.waitForTimeout(9000);
const d0 = vis(page.getByRole('dialog').filter({ hasText: 'Work as Another Agent' }));
if (!(await d0.count())) { await page.getByRole('button', { name: 'Account menu' }).first().click(); await page.waitForTimeout(1500); await vis(page.getByText(/^Work as Another Agent/)).first().click(); await page.waitForTimeout(3000); }
const dlg = vis(page.locator('[role=dialog]')).last(); const s = dlg.locator('input').first(); if (await s.count()) { await s.fill('Blue Lagoon'); await page.waitForTimeout(2500); }
await vis(dlg.getByText('AG-00832')).first().click(); await page.waitForTimeout(1500);
const go = vis(dlg.getByRole('button', { name: /^(Continue|Start|Work as|Switch|Sign in)/ })).last(); if (await go.count()) await go.click(); await page.waitForTimeout(8000);
const res = {};
for (const [i, o] of STAYS) res[`${i}..${o}`] = await page.evaluate(async ([i, o]) => { const tok = localStorage.getItem('pb.token');
  const r = await fetch('https://apiproxy.sahilprojects6856.workers.dev/business/hotel/search', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ cityCode: 'DXB', checkIn: i, checkOut: o, guestNationality: 'IN', rooms: [{ adults: 2, children: 0, childrenAges: [] }] }) });
  const j = await r.json().catch(() => null); const h = (j?.hotels || []).find(h => /Al Ras/.test(h.name)); return h ? h.rooms.map(x => { const { name, totalPrice, onRequest, roomCode, board } = x; const extra = Object.fromEntries(Object.entries(x).filter(([k, v]) => /avail|request|status|left|remain|allot|bookable/i.test(k))); return { name, totalPrice, onRequest, roomCode, board, ...extra }; }) : 'hotel not returned (' + r.status + ', ' + (j?.hotels || []).length + ' hotels)'; }, [i, o]);
console.log(JSON.stringify(res, null, 1)); fs.writeFileSync('scratch/mx27/out/r-api-' + (process.env.TAG || 'x') + '.json', JSON.stringify(res, null, 1)); await browser.close();
