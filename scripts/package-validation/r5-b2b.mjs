// 26 Dec retest of PB2B-72..79 in the agent portal (agent Sahil Chauhan, QA agent login of b2b-automation).
// Without --book: READ ONLY up to a filled checkout (no Pay). With --book: pays from the credit line (standing OK for realistic DMC bookings).
// Package 92 (Dynamic, April) -> PB2B-78; package 90 (Contracted, March) with the room upgrade -> PB2B-77, 75, 79, 74 (+72, 73, 76 checked in the ERP afterwards).
import { chromium } from '@playwright/test';
import fs from 'fs';
const AUTH = '../b2b-automation/playwright/.auth/b2b.json';
const D = 'reports/Package-Validation/26dec/shots';
const n = s => (s || '').replace(/\s+/g, ' ').trim(); const GO = process.argv.includes('--book');
const M = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June' };
const b = await chromium.launch(); const ctx = await b.newContext({ storageState: AUTH, viewport: { width: 1500, height: 950 } }); const p = await ctx.newPage();
const out = { sent: [] };
p.on('request', r => { if (!['GET', 'OPTIONS'].includes(r.method()) && /runasp|apiproxy/.test(r.url()) && !/ai\/|hubs|auth/.test(r.url())) out.sent.push(r.method() + ' ' + r.url().replace(/^https:\/\/[^/]+/, '') + ' ' + (r.postData() || '').slice(0, 600)); });
p.on('response', async r => { if (r.request().method() === 'POST' && /book|checkout|reserv|pay/i.test(r.url())) out.sent.push('  -> ' + r.status() + ' ' + (await r.text().catch(() => '')).slice(0, 800)); });
const shot = (nm, full = true) => p.screenshot({ path: `${D}/${nm}.png`, fullPage: full, timeout: 90000 }).catch(() => {});
async function search(date, to) {
  await p.goto('https://b2b.nexgenpilot.com/search/packages'); await p.waitForTimeout(9000);
  // 26 Dec form: "Travel date – To date" range. On a fresh form the first click picks the TO date; the To date must be after the travel date.
  const di = p.locator('input[placeholder="Travel date – To date"]');
  const pop = p.locator('.MuiPopper-root[role=tooltip]').filter({ hasText: /Select/ }).last();
  const MI = Object.values(M).concat(['July','August','September','October','November','December']);
  const goMonth = async d => { const [, mon, yy] = d.split(' '); const want = Number(yy) * 12 + MI.indexOf(M[mon]);
    for (let i = 0; i < 30; i++) { const h = n(await pop.innerText()).match(/(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/); const cur = Number(h[2]) * 12 + MI.indexOf(h[1]);
      if (cur === want) return; await pop.locator(cur < want ? '.MuiPickersArrowSwitcher-nextIconButton' : '.MuiPickersArrowSwitcher-previousIconButton').first().click(); await p.waitForTimeout(400); } };
  const pickD = async d => { await goMonth(d); await pop.getByRole('gridcell', { name: String(Number(d.split(' ')[0])), exact: true }).click(); await p.waitForTimeout(1000); };
  const head = async () => n(await pop.innerText().catch(() => ''));
  await di.click(); await p.waitForTimeout(1500);
  if (/Select to date/.test(await head())) { await pickD(to); await di.click(); await p.waitForTimeout(1500); }
  out.datePickerHead = (await head()).slice(0, 25);
  await pickD(date); if (/Select to date/.test(await head())) await pickD(to);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500); out['dates ' + date] = await di.inputValue();
  const dest = p.getByPlaceholder('Any destination'); await dest.focus(); await p.keyboard.type('Dubai', { delay: 60 }); await p.waitForTimeout(3000);
  const opt = p.getByRole('option', { name: 'Dubai' }).first(); if (await opt.count()) await opt.click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: /^Search (Packages|Bundles)$/ }).click(); await p.waitForTimeout(15000);
}
const card = name => p.locator('div').filter({ hasText: name }).filter({ has: p.getByRole('button', { name: /Customize & Book|Book/ }) }).last();
try {
  // PB2B-78: Dynamic package for an agent without Package Builder
  await search('10 Apr 2027', '13 Apr 2027');
  const body = n(await p.locator('body').innerText()); out.aprilResults = body.slice(0, 1500); await shot('r5-april-results');
  const dyn = card('Dubai Creek & City Flexi Stay');
  out.dynamicShown = await dyn.count() > 0;
  if (out.dynamicShown) { out.dynamicButtons = (await dyn.getByRole('button').allInnerTexts()).map(n);
    const cb = dyn.getByRole('button', { name: /Customize & Book/ }).first();
    if (await cb.count()) { await cb.click(); await p.waitForTimeout(10000); out.dynamicAfterClick = n(await p.locator('body').innerText()).slice(0, 1200); out.dynamicUrl = p.url(); await shot('r5-dynamic-open'); } }
  // package 90 in March
  await search('17 Mar 2027', '20 Mar 2027'); out.marchResults = n(await p.locator('body').innerText()).slice(0, 1500); await shot('r5-march-results');
  const c90 = card('Dubai City & Desert Explorer'); out.c90 = await c90.count();
  await c90.getByRole('button', { name: /Customize & Book/ }).first().click(); await p.waitForTimeout(10000);
  out.customize = n(await p.locator('body').innerText()).slice(0, 2500); await shot('r5-customize');
  const up = p.getByRole('button', { name: 'Upgrade' }).first(); out.upgradeButtons = await p.getByRole('button', { name: 'Upgrade' }).count();
  if (await up.count()) { await up.click(); await p.waitForTimeout(5000); const d = p.locator('[role=dialog]').last(); out.upgradeDialog = n(await d.innerText()).slice(0, 1500); await shot('r5-upgrade-dialog', false);
    await d.getByRole('button', { name: 'Upgrade' }).last().click(); await p.waitForTimeout(8000); out.afterUpgrade = n(await p.locator('body').innerText()).slice(0, 2000); }
  await p.getByRole('button', { name: /^Book$/ }).last().click(); await p.waitForTimeout(12000);
  out.checkoutUrl = p.url(); out.checkout = n(await p.locator('body').innerText()).replace(/^.*?Keep Open/, '').slice(0, 3000);
  out.titleFields = await p.locator('input:visible').evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || e.placeholder || e.name || e.id) + '=' + e.value).filter(s => /title|Mr|Ms|Mrs/i.test(s)));
  out.comboValues = (await p.getByRole('combobox').filter({ visible: true }).allInnerTexts()).map(n);
  await shot('r5-checkout-empty');
  const tb = name => p.getByRole('textbox', { name }).filter({ visible: true });
  await tb(/^First name/).nth(0).fill('Vikram'); await tb(/^Last name/).nth(0).fill('Rao');
  await tb(/^First name/).nth(1).fill('Ananya'); await tb(/^Last name/).nth(1).fill('Rao');
  // titles are empty + required now (PB2B-79): lead Mr, 2nd traveller Mrs
  const titles = p.getByRole('combobox', { name: /^Title/ }).filter({ visible: true });
  out.titleCombos = await titles.count(); out.titleDefaults = (await titles.allInnerTexts()).map(n);
  for (const [i, t] of [[0, 'Mr'], [1, 'Mrs']]) { if (i >= out.titleCombos) break; await titles.nth(i).click(); await p.waitForTimeout(800); if (!i) out.titleOptions = (await p.getByRole('option').allInnerTexts()).map(n);
    await p.getByRole('option', { name: new RegExp('^' + t + '\\.?$') }).first().click(); await p.waitForTimeout(500); }
  out.titlesSet = (await titles.allInnerTexts()).map(n);
  await tb(/^Email/).first().fill('vikram.rao@example.com');
  const mob = p.getByRole('textbox', { name: /^Mobile/ }).filter({ visible: true }); for (let i = 0; i < await mob.count(); i++) await mob.nth(i).fill('501234567').catch(() => {});
  await tb(/^Pickup from/).first().fill('DXB Terminal 3').catch(e => out.pickupErr = e.message.slice(0, 80));
  await tb(/^Drop at/).first().fill('Bastakiya Courtyard Hotel').catch(() => {});
  const hh = p.getByPlaceholder('hh:mm AM').filter({ visible: true }); out.timeBoxes = await hh.count();
  if (out.timeBoxes) { const pt = hh.last(); await pt.click(); await p.waitForTimeout(1500); const pop = p.locator('.MuiPickersPopper-root, .MuiPopover-root, [role=dialog]').filter({ hasText: /time/i }).last();
    for (const v of ['03', '15', 'PM']) { const it = pop.getByText(v, { exact: true }).first(); await it.scrollIntoViewIfNeeded().catch(() => {}); await it.click().catch(() => {}); await p.waitForTimeout(400); }
    await pop.getByRole('button', { name: 'Done' }).click().catch(() => {}); await p.waitForTimeout(800); out.pickupTime = await pt.inputValue(); }
  await tb(/^Flight/).first().fill('AI 995').catch(() => {});
  await p.getByRole('checkbox', { name: /accept the booking terms/i }).check().catch(async () => p.getByText(/I accept the booking terms/).click());
  await p.waitForTimeout(1500); out.filledErrors = (await p.locator('.Mui-error, [role=alert]').allInnerTexts()).map(n).filter(Boolean);
  out.payButton = (await p.getByRole('button', { name: /^Pay / }).allInnerTexts()).map(n);
  await shot('r5-checkout-filled');
  if (GO) {
    await p.getByRole('button', { name: /^Pay AED/ }).click(); await p.waitForTimeout(10000); await p.getByText(/^Credit line/).first().click().catch(() => {}); await p.waitForTimeout(800);
    await p.getByRole('button', { name: /from credit line/ }).click(); await p.waitForTimeout(25000);
    out.afterUrl = p.url(); out.after = n(await p.locator('body').innerText()).replace(/^.*?Keep Open/, '').slice(0, 2500); await shot('r5-booked');
  }
} catch (e) { out.error = String(e).slice(0, 400); await shot('r5-error'); }
fs.writeFileSync(`scratch/pkg26/r5${GO ? '-book' : ''}.json`, JSON.stringify(out, null, 1)); const { sent, ...rest } = out; console.log(JSON.stringify(rest, null, 1).slice(0, 16000)); console.log(sent.join('\n').slice(0, 4000));
await b.close();
