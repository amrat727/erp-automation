// Supplier 602 > Contacts > Edit. PROBE=1: wrong inputs in Add Contact (saves blocked). Otherwise WRITE: 3 contacts + primary address, Done.
// Contact 3 is first saved with contact 1's e-mail in capitals (rule: no duplicate e-mails in one supplier); if that is accepted it is corrected afterwards.
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 602, PROBE = process.env.PROBE === '1';
const { browser, page, log, api } = await session({ allowWrites: !PROBE }); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const main = () => vis(page.locator('main')).last();
const out = {};
async function editMode() { await page.goto(`/suppliers/${ID}/contacts`); await page.waitForTimeout(9000); await vis(page.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000); }
async function addContact(c) {
  await vis(page.getByRole('button', { name: 'Add Contact' })).last().click(); await page.waitForTimeout(2000);
  const d = vis(page.locator('[role=dialog]')).last();
  if (c.name !== undefined) await d.getByPlaceholder('Full name').fill(c.name);
  if (c.role) { const r = d.locator('input[role=combobox]').first(); await r.click(); await page.waitForTimeout(1200); await vis(page.getByRole('option', { name: c.role, exact: true })).first().click(); }
  if (c.designation) await d.getByPlaceholder('Reservations Manager').fill(c.designation);
  if (c.dept) await d.getByPlaceholder('Front Office').fill(c.dept);
  if (c.email !== undefined) await d.getByPlaceholder('name@company.com').fill(c.email);
  if (c.phone) await d.getByPlaceholder('Phone number').fill(c.phone);
  if (c.mobile) await d.getByPlaceholder('Mobile number').fill(c.mobile);
  const sw = d.locator('input[role=switch]'); if (c.primary === false && await sw.isChecked().catch(() => false)) await sw.click();
  const kept = await d.locator('input').evaluateAll(e => e.map(x => x.value).filter(v => v && v !== 'on'));
  await d.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(1800);
  const still = await vis(page.locator('[role=dialog]')).count();
  const msgs = [...new Set((await vis(page.locator('[role=dialog] .Mui-error, [role=dialog] .MuiFormHelperText-root, [role=dialog] [class*=error], [role=alert]')).allInnerTexts()).map(clean).filter(Boolean))];
  if (still) { await shot(page, 'p5-dialog-' + (c.tag || 'x'), false); await vis(page.getByRole('button', { name: 'Cancel', exact: true })).last().click().catch(() => {}); await page.waitForTimeout(800); }
  return { kept, dialogStillOpen: !!still, msgs };
}
const long = n => 'Mohammed Abdulrahman Saeed Al Mansoori Bin Khalifa '.repeat(4).slice(0, n);
try {
  await editMode();
  if (PROBE) {
    for (const [tag, c] of Object.entries({ empty: {}, 'email-bad': { name: 'Ravi Menon', role: 'Reservations', email: 'ravi.menon@' }, 'name-151': { name: long(151), role: 'Reservations', email: 'ravi.menon@example.invalid' },
      'phone-letters': { name: 'Ravi Menon', role: 'Reservations', email: 'ravi.menon@example.invalid', phone: 'office line' }, 'no-role': { name: 'Ravi Menon', email: 'ravi.menon@example.invalid' } })) {
      out[tag] = await addContact({ ...c, tag }); console.log(tag.padEnd(14), JSON.stringify(out[tag]).slice(0, 300)); }
    out.blocked = log.filter(l => /BLOCKED (PUT|POST)/.test(l)).map(l => l.slice(0, 200));
  } else {
    const C = [
      { tag: 'c1', name: 'Ravi Menon', role: 'Reservations Manager', designation: 'Reservations Manager', dept: 'Reservations', email: 'ravi.menon@example.invalid', phone: '+971 4 338 5121', mobile: '+971 50 418 2276' },
      { tag: 'c2', name: 'Aisha Al Marri', role: 'Accounts', designation: 'Accounts Executive', dept: 'Finance', email: 'aisha.almarri@example.invalid', phone: '+971 4 338 5124', mobile: '+971 55 902 6613', primary: false },
      { tag: 'c3', name: 'Karim Haddad', role: 'Operations', designation: 'Desert Operations Supervisor', dept: 'Operations', email: 'RAVI.MENON@example.invalid', phone: '+971 4 338 5126', mobile: '+971 52 774 0391', primary: false },
    ];
    if (process.env.ONLYC) { C.splice(0, C.length, ...C.filter(c => c.tag === process.env.ONLYC)); C[0].email = process.env.EMAIL || C[0].email; }
    for (const c of C) { out[c.tag] = await addContact(c); console.log(c.tag, JSON.stringify(out[c.tag]).slice(0, 250)); }
    const sec = t => vis(page.locator(`xpath=//main//*[normalize-space(text())="${t}"]`)).first();
    const inPrimary = (label, tag = 'input') => vis(page.locator(`xpath=//main//*[normalize-space(text())="Primary address"]/following::*[normalize-space(text())="${label}"][1]/following::${tag}[1]`)).first();
    for (const [l, v] of [['Address line 1', 'Warehouse 14, Street 6B'], ['Address line 2', 'Al Quoz Industrial Area 3'], ['Address line 3', 'P.O. Box 391742'], ['Postal code', '391742'], ['Phone', '+971 4 338 5120'], ['Email', 'alwasl.reservations@example.invalid'], ['Fax', '+971 4 338 5129']]) {
      const f = inPrimary(l); if (await f.count()) await f.fill(v); else (out.noField ||= []).push(l); }
    for (const [l, v] of [['Country', 'United Arab'], ['State', 'Dubai'], ['City', 'Dubai']]) { const f = inPrimary(l); if (!(await f.count())) { (out.noField ||= []).push(l); continue; }
      const cur = await f.inputValue(); if (cur && new RegExp(v, 'i').test(cur)) continue; await f.click(); await f.fill(v); await page.waitForTimeout(1500);
      const o = vis(page.getByRole('option')).filter({ hasText: new RegExp('^' + v, 'i') }).first(); if (await o.count()) await o.click(); else (out.noOption ||= []).push(l + ': ' + (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 5)); }
    await shot(page, 'p5-before-done');
    await vis(page.getByRole('button', { name: /^(Done|Save)$/ })).last().click();
    for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; }
    out.toast = await toast(page); await page.waitForTimeout(3000);
    out.after = clean(await main().innerText()).split('Financials\nContent').pop().slice(0, 2500); await shot(page, 'p5-after');
    out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.req.slice(0, 200)} => ${a.res.slice(0, 250)}`);
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p5-error'); }
fs.writeFileSync(`scratch/sup23/p5-${PROBE ? 'probe' : 'write'}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 6000));
await browser.close();
