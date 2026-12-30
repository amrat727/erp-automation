// 30 Dec READ-ONLY: top-bar Search (Ctrl K) - does it find 000894 by client reference AGH-DESAI-0312 (as the Client reference tooltip says)?
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, log } = await start(1500, 1000);
const out = {};
await page.goto('/reservations'); await vis(page.getByRole('button', { name: /Add Reservation/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(3000);
const box = page.locator('header').getByText('Search', { exact: true }).first();
out.headerSearchHtml = await page.evaluate(() => { const e = [...document.querySelectorAll('body *')].find(x => x.children.length === 0 && x.textContent.trim() === 'Ctrl K'); let p = e; for (let i = 0; i < 3 && p; i++) p = p.parentElement; return p ? p.outerHTML.replace(/<path[^>]*>/g, '').replace(/ class="[^"]*"/g, '').slice(0, 1500) : 'none'; });
for (const q of ['AGH-DESAI-0312', '000894', '894', 'Rohan Desai']) {
  const e = page.getByText('Ctrl K', { exact: true }).first(); const bb = await e.boundingBox(); await page.mouse.click(bb.x - 60, bb.y + bb.height / 2); await page.waitForTimeout(1500);
  const inp = page.locator('input:focus'); out.focused = await inp.evaluate(x => x.placeholder).catch(() => 'none');
  if (!(await inp.count())) { out[q] = 'no focused input after clicking Search'; await sh('gsearch-none', false); await page.keyboard.press('Escape'); continue; }
  await inp.fill(q); await page.waitForTimeout(6000);
  out[q] = clean(await vis(page.locator('[role=dialog], [role=listbox], .MuiPopover-paper, .MuiPopper-root, .MuiModal-root')).last().innerText().catch(() => '')).slice(0, 1200);
  await sh('gsearch-' + q.replace(/\W/g, ''), false); await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
}
out.blocked = log; fs.writeFileSync('scratch/res29/p16-global-search.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
