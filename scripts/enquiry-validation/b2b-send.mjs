// B2B portal (agent Sahil Chauhan): header "Send an enquiry" > New Enquiry > fill like an agent > Send Enquiry. Then My Enquiries.
import { b2b } from '../lib/b2b-lib.mjs';
import { clean, rec, typeDate } from './lib.mjs';
import fs from 'fs';
const S = 'reports/Enquiry-Validation/shots/'; const out = {};
const { browser, page, log, api } = await b2b({ allowWrites: !process.env.BLOCK });
try {
  await page.goto('/'); await page.waitForTimeout(10000);
  await page.getByRole('button', { name: /Send an enquiry/ }).first().click(); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]').filter({ visible: true }).last();
  await d.getByLabel('Customer name').fill('Vikram Rao');
  await d.getByLabel('Email').fill('vikram.rao@example.invalid');
  await d.getByLabel('Phone').fill('+91 80 4111 2233');
  const lf = d.getByLabel('Looking for'); await lf.click(); await page.waitForTimeout(1200);
  out.lookingForOptions = await page.getByRole('option').allInnerTexts();
  await page.getByRole('option').filter({ hasText: /Hotel/ }).first().click().catch(() => page.getByRole('option').first().click()); await page.waitForTimeout(500);
  await d.getByLabel('Destination').fill('Dubai');
  const dts = d.getByPlaceholder('DD MMM YYYY');
  for (const [i, day] of [[0, '20'], [1, '24']]) { await dts.nth(i).click(); await page.waitForTimeout(1200);
    for (let k = 0; k < 14; k++) { const lbl = await page.locator('.MuiPickersCalendarHeader-label').filter({ visible: true }).first().innerText().catch(() => ''); if (/March 2027/.test(lbl)) break; await page.getByRole('button', { name: 'Next month' }).filter({ visible: true }).first().click(); await page.waitForTimeout(400); }
    await page.locator('[role=grid] button, [role=gridcell]').filter({ visible: true }).filter({ hasText: new RegExp('^' + day + '$') }).first().click(); await page.waitForTimeout(800); out['date' + i] = await dts.nth(i).inputValue(); }
  await d.getByLabel('Children', { exact: true }).fill('1'); await page.keyboard.press('Tab'); await page.waitForTimeout(800);
  out.afterChild = clean(await d.innerText()).slice(0, 800);
  await d.getByPlaceholder('Anything else we should know').fill('Family of 3 (child is 7 years old) for 4 nights in Dubai, 4-star hotel near Dubai Mall with breakfast, plus Burj Khalifa At the Top tickets. Please share your best rate.');
  await d.screenshot({ path: S + 'b2b-E4-form.png' });
  const n0 = api.length; await d.getByRole('button', { name: 'Send Enquiry' }).click(); await page.waitForTimeout(8000);
  out.toast = clean(await page.locator('[role=status],[role=alert],.MuiAlert-message').allInnerTexts().then(a => a.join(' | ')).catch(() => ''));
  out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 600)}`);
  out.after = clean(await page.locator('[role=dialog]').filter({ visible: true }).last().innerText().catch(() => '(dialog closed)')).slice(0, 1200);
  await page.screenshot({ path: S + 'b2b-E4-after-send.png' });
  const post = api.slice(n0).find(c => c.m === 'POST' && c.status < 300); if (post && !process.env.BLOCK) { let j = {}; try { j = JSON.parse(post.res); } catch {} rec({ type: 'enquiry from B2B portal (agent Sahil Chauhan)', id: j.id, ref: j.ref, name: 'Vikram Rao' }); out.ref = j.ref; }
} catch (e) { out.error = String(e).split('\n')[0]; await page.screenshot({ path: S + 'b2b-E4-error.png' }); }
out.blocked = log; fs.writeFileSync('scratch/enq23/b2b-E4.json', JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 4000)); await browser.close();
