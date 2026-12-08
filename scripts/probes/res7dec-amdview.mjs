// 7 Dec 2026 (READ-ONLY, writes blocked): one amendment request in the ERP - API detail + the Amendment Requests detail view.
//   node scripts/probes/res7dec-amdview.mjs 2
import { open } from '../lib/probe-lib.mjs';
const ID = Number(process.argv[2] || 2);
const { browser, page } = await open({ log: [] });
await page.setViewportSize({ width: 1500, height: 950 });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000); await page.getByRole('link', { name: 'Amendment Requests' }).or(page.getByText('Amendment Requests', { exact: true })).first().click(); await page.waitForTimeout(6000);
const r = await page.request.fetch(base + `/reservation-amendments/${ID}`, { headers: { authorization: auth } });
console.log('DETAIL', r.status(), (await r.text()).slice(0, 3000));
console.log('URL', page.url());
console.log('LIST', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1200));
await page.getByText(`AMD-${ID}`, { exact: true }).first().click().catch(e => console.log('open', String(e).split('\n')[0]));
await page.waitForTimeout(4000);
console.log('VIEW', (await page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible, main').last().innerText()).replace(/\s+/g, ' ').slice(0, 2500));
console.log('BUTTONS', JSON.stringify(await page.locator('[role=dialog]:visible button, .MuiDrawer-paper:visible button, main button').allInnerTexts()));
await page.screenshot({ path: `screenshots/res7dec/amd-${ID}-view.png`, fullPage: true });
await browser.close();
