// WRITE (own supplier 603): Configuration > Edit > Available addons + Extras rows (stay dates 25-30 Apr 2027 only) > Save. PROBE=1 no save.
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const E = process.env; const PROBE = E.PROBE === '1'; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: !PROBE }); await page.setViewportSize({ width: 1500, height: 1500 });
const out = {}; const bodies = []; page.on('request', q => { if (['POST', 'PUT'].includes(q.method()) && /suppliers/.test(q.url())) bodies.push(q.url() + ' ' + (q.postData() || '').slice(0, 4000)); });
// addon, dates, room(null=all), mandatory, applyOn, charge, adult, child, infant
const ROWS = [
  ['Dhow Creek Dinner Cruise', '26 Apr 2027 – 26 Apr 2027', null, true, 'Pax', 'Per night', '250', '125', '0'],
  ['Airport Transfer (Private Sedan)', '25 Apr 2027 – 30 Apr 2027', null, false, 'Room', 'Once per stay', '120', null, null],
  ['Early Check-in', '25 Apr 2027 – 30 Apr 2027', 'Deluxe Creek View Room', false, 'Room', 'Once per room', '150', null, null],
  ['Romantic Room Decoration', '30 Apr 2027 – 30 Apr 2027', null, false, 'Room', 'Once per room', '200', null, null],
];
async function choose(input, re) { await input.click(); await page.waitForTimeout(900); const o = vis(page.getByRole('option')); const all = await o.allInnerTexts(); const m = o.filter({ hasText: re }); if (!(await m.count())) throw Error('no option ' + re + ' in ' + all.join('/')); await m.first().click(); await page.waitForTimeout(300); return all; }
try {
  await page.goto('/suppliers/603/overview'); await page.waitForTimeout(9000); await vis(page.getByRole('tab', { name: 'Configuration' })).last().click(); await page.waitForTimeout(6000);
  const m = vis(page.locator('main')).last();
  await vis(m.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
  const ad = vis(m.locator('xpath=.//*[normalize-space(text())="Available addons"]/following::input[1]')).first();
  for (const n of ['Dhow Creek Dinner Cruise', 'Early Check-in', 'Airport Transfer (Private Sedan)', 'Romantic Room Decoration']) { await ad.click(); await ad.fill(n.slice(0, 7)); await page.waitForTimeout(1200); await vis(page.getByRole('option')).filter({ hasText: n }).first().click(); await page.waitForTimeout(400); }
  await page.keyboard.press('Escape');
  await choose(m.getByPlaceholder('Pick a currency'), /AED|UAE Dirham/);
  for (let i = 0; i < ROWS.length; i++) {
    await vis(m.getByRole('button', { name: 'Add Extra' })).last().click(); await page.waitForTimeout(1200);
    const [addon, dates, room, mand, applyOn, charge, a, c, inf] = ROWS[i];
    const row = vis(m.locator('xpath=(.//*[normalize-space(text())="Mand."])[last()]/ancestor::table[1]/tbody/tr')).nth(i);
    await choose(row.getByPlaceholder('Pick'), new RegExp('^' + addon.replace(/[()]/g, '.')));
    const dr = row.getByPlaceholder('Start date – End date'); await dr.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace'); await dr.pressSequentially(dates, { delay: 40 }); await page.keyboard.press('Tab'); await page.waitForTimeout(400);
    out['dates' + i] = await dr.inputValue();
    if (room) await choose(row.getByPlaceholder('All').first(), new RegExp('^' + room));
    const mb = row.locator('input[type=checkbox]').first(); if ((await mb.isChecked()) !== mand) { await mb.click({ force: true }); await page.waitForTimeout(300); } out['mand' + i] = await mb.isChecked();
    const txt = row.locator('input[type=text]'); const n = await txt.count();
    await choose(txt.nth(n - 2), new RegExp('^' + applyOn)); await choose(txt.nth(n - 1), new RegExp('^' + charge));
    const nums = row.locator('input[type=number]'); await nums.nth(0).fill(a); if (c != null && await nums.nth(1).isEnabled()) await nums.nth(1).fill(c); if (inf != null && await nums.nth(2).isEnabled()) await nums.nth(2).fill(inf);
    out['row' + i] = clean(await row.innerText()).replace(/\n/g, ' ') + ' | ' + (await row.locator('input').evaluateAll(e => e.map(x => x.type === 'checkbox' ? (x.checked ? 'X' : '_') : x.value))).join(',');
  }
  await m.locator('xpath=(.//*[normalize-space(text())="Extras"])[last()]').scrollIntoViewIfNeeded(); await shot(page, 'A-config-' + (PROBE ? 'probe' : 'filled'), false);
  if (!PROBE) { api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(6000);
    const red = await page.evaluate(() => [...document.querySelectorAll('main *, [role=dialog] *, [role=alert] *')].filter(e => e.children.length === 0 && /rgb\(2[0-9][0-9], [0-9]{1,2}, [0-9]{1,2}\)/.test(getComputedStyle(e).color) && e.innerText && e.innerText.trim().length > 1 && e.innerText.length < 200).map(e => e.innerText.trim()));
    out.msgs = [...new Set(red)]; out.toast = await toast(page); out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 250)}`); out.bodies = bodies.map(b => b.slice(0, 2500));
    await page.waitForTimeout(2000); await shot(page, 'A-config-after', true); }
} catch (e) { out.error = String(e).slice(0, 500); await shot(page, 'A-config-error'); }
fs.writeFileSync('scratch/mx27/a-config.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 6000)); await browser.close();
