// WRITE (own booking only): ERP reservation ID -> header status "Confirmed" -> Cancelled -> read dialog -> confirm (MODE=cancel), guard on guest name
import { session, shot, clean } from './lib.mjs';
const ID = process.argv[2], GUARD = new RegExp(process.argv[3]), MODE = process.env.MODE || 'look'; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: MODE === 'cancel' }); await page.setViewportSize({ width: 1600, height: 1300 });
await page.goto('/reservations/' + ID); await page.waitForTimeout(15000);
const body = clean(await page.locator('body').innerText()); const i0 = body.indexOf(process.env.ANCHOR || 'By Sahil'); const head = body.slice(Math.max(0, i0 - 200), i0 + 200); console.log('HEAD', head.replace(/\n/g, ' '));
if (!GUARD.test(head)) { console.log('guard: wrong reservation'); await browser.close(); process.exit(1); }
await vis(page.getByRole('button', { name: 'Status: Confirmed. Change status', exact: true })).first().click(); await page.waitForTimeout(2000);
console.log('OPTIONS', (await vis(page.locator('[role=menuitem],[role=option],[role=dialog] button')).allInnerTexts()).map(clean).join(' | '));
await vis(page.locator('[role=menuitem],[role=option],[role=dialog] button')).filter({ hasText: /^Cancel/ }).first().click(); await page.waitForTimeout(4000);
const d = vis(page.getByRole('dialog')).last(); console.log('DIALOG', clean(await d.innerText()).replace(/\n/g, ' ').slice(0, 1500)); await shot(page, `PR-res${ID}-cancel-dialog`, false);
if (MODE === 'cancel') {
  const rs = d.locator('textarea, input[type=text]'); if (await rs.count()) await rs.first().fill('Guest changed travel plans - free cancellation');
  api.length = 0; await vis(d.getByRole('button')).filter({ hasNotText: /^(Cancel|Keep|Back|Close)$/i }).last().click(); await page.waitForTimeout(9000);
  console.log('API', api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 400)}`).join('\n'));
  await page.reload(); await page.waitForTimeout(12000); console.log('AFTER', clean(await vis(page.locator('main')).last().innerText()).replace(/\n/g, ' ').slice(0, 600)); await shot(page, `PR-res${ID}-cancelled`, false);
} else await page.keyboard.press('Escape');
await browser.close();
