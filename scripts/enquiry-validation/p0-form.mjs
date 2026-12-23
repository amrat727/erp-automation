// READ-ONLY: Add Enquiry form fields + detail page controls of own enquiry ENQ-000027 (saves blocked).
import { open, text, buttons } from '../lib/probe-lib.mjs';
import fs from 'fs';
const S = 'reports/Enquiry-Validation/shots/'; const out = {}; const log = [];
const { browser, page } = await open({ log }); page.setDefaultTimeout(40000);
console.log('tz', await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone));
await page.goto('/enquiries'); await page.waitForTimeout(9000);
await page.getByRole('button', { name: 'Add Enquiry' }).click(); await page.waitForTimeout(4000);
const dlg = page.locator('[role=dialog]').last();
out.form = (await dlg.innerText()).replace(/\n+/g, ' | ');
out.inputs = await dlg.locator('input,textarea,[role=combobox],select,button').evaluateAll(els => els.map(e => `${e.tagName}|${e.getAttribute('type')||''}|${e.getAttribute('placeholder')||''}|${e.getAttribute('aria-label')||''}|${(e.innerText||'').slice(0,30)}`));
await dlg.screenshot({ path: S + 'p0-add-form.png' });
await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
// own enquiry 27 detail
await page.goto('/enquiries/27'); await page.waitForTimeout(9000);
const main = page.locator('main').first();
out.detail27 = (await main.innerText()).replace(/\n+/g, ' | ').slice(-2500);
await page.screenshot({ path: S + 'p0-detail-27.png', fullPage: true });
// status menu (click "New" status chip) - only open it
for (const name of ['New']) { const b = page.getByRole('button', { name, exact: true }).last(); if (await b.count()) { await b.click(); await page.waitForTimeout(1500); out.statusMenu = await page.locator('[role=menu],[role=listbox]').last().innerText().catch(() => ''); await page.screenshot({ path: S + 'p0-status-menu.png' }); await page.keyboard.press('Escape'); } }
// Create Quote / Create Reservation - see where they go, do not save
for (const name of ['Create Quote', 'Create Reservation']) {
  await page.goto('/enquiries/27'); await page.waitForTimeout(8000);
  await page.getByRole('button', { name }).click(); await page.waitForTimeout(6000);
  out[name] = { url: page.url(), text: (await page.locator('[role=dialog]').last().innerText().catch(async () => await text(page))).replace(/\n+/g, ' | ').slice(0, 1500) };
  await page.screenshot({ path: S + `p0-${name.replace(/ /g, '-').toLowerCase()}.png`, fullPage: true });
}
// Edit form
await page.goto('/enquiries/27'); await page.waitForTimeout(8000);
await page.getByRole('button', { name: 'Edit' }).click(); await page.waitForTimeout(3000);
out.edit = (await page.locator('[role=dialog]').last().innerText().catch(() => '')).replace(/\n+/g, ' | ');
out.blocked = log;
fs.writeFileSync('scratch/enq23/p0-form.json', JSON.stringify(out, null, 1)); await browser.close();
console.log(JSON.stringify(out, null, 1).slice(0, 9000));
