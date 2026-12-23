// Read-only look at the Reservation list and reservation 000828 (tabs, header buttons, menus).
import { session, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = {};
const shot = n => page.screenshot({ path: `reports/Reservation-Validation/shots/${n}.png`, fullPage: true });
await page.goto('/reservations'); await vis(page.getByRole('button', { name: 'Add Reservation' })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
out.listButtons = await vis(page.locator('main button')).evaluateAll(e => e.map(b => b.innerText.trim() || b.getAttribute('aria-label')).filter(Boolean).slice(0, 30));
out.listHeaders = await vis(page.locator('main thead th')).allInnerTexts(); await shot('p0-list');
await page.goto('/reservations/828'); await page.waitForTimeout(9000);
out.tabs = await vis(page.getByRole('tab')).allInnerTexts();
const main = vis(page.locator('main')).last();
out.header = clean(await main.innerText()).slice(0, 1500);
out.buttons = await vis(main.locator('button')).evaluateAll(e => e.map(b => (b.innerText.trim() || b.getAttribute('aria-label') || '') + (b.disabled ? ' [disabled]' : '')).filter(Boolean));
await shot('p0-res828');
out.tabText = {};
for (const t of out.tabs.filter(t => !/Workspace|Reservation -/.test(t))) {
  const tab = vis(page.getByRole('tab', { name: new RegExp('^' + t.split('\n')[0]) })).first(); await tab.click().catch(() => {}); await page.waitForTimeout(3500);
  const tx = clean(await main.innerText()); out.tabText[t] = tx.slice(tx.indexOf('Feedback') + 8, tx.indexOf('Feedback') + 2000);
  await shot('p0-res828-' + t.replace(/\W+/g, '_'));
}
fs.writeFileSync('scratch/res23/p0-explore.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify({ listButtons: out.listButtons, listHeaders: out.listHeaders, tabs: out.tabs, buttons: out.buttons }, null, 1));
await browser.close();
