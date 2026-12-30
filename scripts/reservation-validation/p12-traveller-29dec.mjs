// 29 Dec copy of p1-traveller.mjs: writes to 29dec/shots and scratch/res29.
// Usage: ID=828 T='[{"type":"Adult","title":"Mr","first":"Rajesh","last":"Sharma","dob":"14 Mar 1984","lead":true,"email":"...","mobile":"..."}]' TAG=R1-trav node ...
// Travellers tab > Add Traveller for each entry; records the saved rows and any errors.
import { session, shot, typeDate, clean } from './lib.mjs';
import fs from 'fs';
const { ID, T, TAG = 'trav' } = process.env;
const list = JSON.parse(T);
const { browser, page } = await session(); await page.setViewportSize({ width: 1500, height: 1400 });
const vis = l => l.filter({ visible: true });
const out = { ID, saves: [], each: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp|apiproxy/.test(r.url()) && !/hubs|ai\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^https:\/\/[^/]+/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3500);
  await vis(page.getByRole('tab', { name: /^Travellers/ })).first().click(); await page.waitForTimeout(3000);
  for (const t of list) {
    const e = { name: `${t.first} ${t.last}` };
    await vis(page.getByRole('button', { name: /Add Traveller/ })).first().click(); await page.waitForTimeout(2000);
    const d = vis(page.locator('[role=dialog], .MuiDrawer-paper')).last();
    e.typeArea = clean(await d.innerText()).slice(0, 160); await vis(d.getByRole('button', { name: new RegExp('^' + t.type) }).or(d.getByText(t.type, { exact: true }))).first().click({ timeout: 5000 }).catch(() => { e.typeNotClickable = true; }); await page.waitForTimeout(500);
    if (t.title) { await vis(d.getByPlaceholder('Select title').or(d.getByRole('combobox'))).first().click(); await page.waitForTimeout(800); e.titles = await vis(page.getByRole('option')).allInnerTexts(); await vis(page.getByRole('option', { name: t.title, exact: true })).first().click(); await page.waitForTimeout(400); }
    await vis(d.getByPlaceholder('First name')).first().fill(t.first);
    await vis(d.getByPlaceholder('Last name')).first().fill(t.last);
    if (t.dob) await typeDate(page, vis(d.getByPlaceholder('DD MMM YYYY')).first(), t.dob);
    if (t.age !== undefined) await vis(d.getByPlaceholder('Age')).first().fill(String(t.age));
    await page.waitForTimeout(600); e.ageShown = await vis(d.getByPlaceholder('Age')).first().inputValue().catch(() => '');
    const lead = vis(d.locator('input[type=checkbox]')).first(); if (await lead.count()) { const on = await lead.isChecked(); if (!!t.lead !== on) { await lead.click(); await page.waitForTimeout(300); } }
    if (t.email) await vis(d.getByPlaceholder('Email')).first().fill(t.email);
    if (t.mobile) { const m = vis(d.locator('input[type=tel], input[placeholder*=obile i], input[name*=mobile i]')).first(); if (await m.count()) await m.fill(t.mobile); else e.noMobileField = true; }
    e.form = clean(await d.innerText()).slice(0, 400);
    await vis(d.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(3000);
    e.errors = (await vis(page.locator('.Mui-error, .MuiFormHelperText-root.Mui-error')).allInnerTexts().catch(() => [])).filter(Boolean);
    e.toast = (await vis(page.locator('.MuiAlert-message, [role=alert]')).allInnerTexts().catch(() => [])).join(' | ');
    if (await vis(page.locator('[role=dialog]')).count()) { await shot(page, `../29dec/shots/p1-${TAG}-${t.first}-stuck`); await page.keyboard.press('Escape'); }
    out.each.push(e);
  }
  await page.waitForTimeout(1500); const tx = clean(await vis(page.locator('main')).last().innerText()); out.after = tx.slice(tx.lastIndexOf('Travellers'), tx.lastIndexOf('Travellers') + 900);
  await shot(page, `../29dec/shots/p1-${TAG}-after`);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `../29dec/shots/p1-${TAG}-error`); }
fs.writeFileSync(`scratch/res29/p1-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
