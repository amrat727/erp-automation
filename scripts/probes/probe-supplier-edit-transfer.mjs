// Helper (not a test): READ-ONLY (every save blocked; only searches go through)
//  1. Supplier 47 Overview > Edit: every field / switch / option in edit mode, and what an empty or bad value shows on Save
//  2. Supplier 47 Products: which product types "Choose a product type" offers (only the ticked services?)
//  3. Product Search > Transfer: Dubai, arrival from the airport -> which transfer suppliers / prices come back
//   node scripts/probes/probe-supplier-edit-transfer.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const log = [];
const { browser, page } = await open({ log, allow: /\/transfer\/search|\/activity\/search|\/hotel\/search/ });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
fs.mkdirSync('screenshots/supplier-effects', { recursive: true });
let tresp = null;
page.on('response', async r => { if (/\/transfer\/search/.test(r.url())) tresp = { status: r.status(), req: r.request().postData(), body: (await r.text().catch(() => '')).slice(0, 2500) }; });

// 1. edit mode
await page.goto('/suppliers/47/overview'); await page.locator('main').getByText(/^Online$/).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
await page.getByRole('button', { name: /^Edit$/ }).first().click(); await page.waitForTimeout(2500);
const fields = await page.evaluate(() => [...document.querySelectorAll('main input, main textarea, main [role=switch], main [role=combobox]')].filter(e => e.offsetParent).map(e => {
  const box = e.closest('div[class*=MuiFormControl], div[class*=field], label, div');
  const lab = e.getAttribute('aria-label') || e.placeholder || (e.closest('label') || {}).innerText || e.name || '';
  return `${e.tagName.toLowerCase()}[${e.type || e.getAttribute('role') || ''}] "${lab.trim().slice(0, 40)}" = "${(e.value ?? '').toString().slice(0, 40)}"${e.checked !== undefined && e.type === 'checkbox' ? ' checked=' + e.checked : ''}${e.disabled ? ' (disabled)' : ''}${e.maxLength > 0 ? ' max=' + e.maxLength : ''}`;
}));
console.log('1. edit-mode fields:\n  ' + fields.join('\n  '));
console.log('1. edit-mode text:', clean(await page.locator('main').innerText()).slice(0, 900));
await page.screenshot({ path: 'screenshots/supplier-effects/overview-edit.png', fullPage: true });

const field = label => page.locator('main').getByText(new RegExp('^' + label + '$')).first().locator('xpath=ancestor::*[.//input or .//textarea][1]').locator('input, textarea').first();
for (const [label, bad] of [['Email', 'abc'], ['Website', 'abc'], ['Phone', 'abcdef'], ['Legal name', 'x'.repeat(300)], ['External code', 'x'.repeat(120)]]) {
  try {
    const f = field(label); await f.fill(bad); await f.blur(); await page.waitForTimeout(800);
    const v = await f.inputValue();
    const msg = clean(await f.locator('xpath=ancestor::*[contains(@class,"MuiFormControl") or contains(@class,"MuiTextField")][1]').innerText().catch(() => ''));
    console.log(`1. ${label} <- "${bad.slice(0, 20)}${bad.length > 20 ? '…(' + bad.length + ')' : ''}": kept ${v.length} chars | message: "${msg}"`);
  } catch (e) { console.log(`1. ${label}: not found (${e.message.slice(0, 60)})`); }
}
// Part of a chain -> Yes
const chain = page.locator('main').getByText(/^Part of a chain$/).first().locator('xpath=ancestor::*[.//input[@type="checkbox"] or .//*[@role="switch"]][1]').locator('input[type=checkbox], [role=switch]').first();
if (await chain.count()) { await chain.click({ force: true }); await page.waitForTimeout(1000); console.log('1. after "Part of a chain" on:', clean(await page.locator('main').innerText()).match(/Part of a chain.{0,160}/)?.[0]); }
await page.getByRole('button', { name: /^Save$/ }).first().click({ timeout: 10000 }).catch(e => console.log('save click:', e.message.slice(0, 80)));
await page.waitForTimeout(3000);
const after = clean(await page.locator('main').innerText());
console.log('1. after Save - messages:', JSON.stringify(after.match(/[^.]{0,60}(required|invalid|valid|must|enter a|problem)[^.]{0,60}/gi)?.slice(0, 10)));
console.log('1. requests blocked (nothing saved):', JSON.stringify(log));
await page.screenshot({ path: 'screenshots/supplier-effects/overview-edit-save.png', fullPage: true });

// 2. product types offered for supplier 47 (Hotel, Excursion, Transfer ticked)
await page.goto('/suppliers/47/products'); await page.waitForTimeout(6000);
const pt = page.getByPlaceholder(/product type/i).or(page.getByText('Choose a product type')).first();
await pt.click().catch(() => {}); await page.waitForTimeout(1500);
console.log('2. product types offered:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
await page.keyboard.press('Escape');

// 3. transfer search
await page.goto('/product-search'); await page.waitForTimeout(5000);
if (await page.getByRole('heading', { name: 'Select an agent to continue' }).isVisible().catch(() => false)) {
  await page.locator('main').getByRole('combobox').first().click({ timeout: 90000 });
  await page.keyboard.type('QA Auto B2B Agent', { delay: 20 });
  await page.getByRole('option', { name: /QA Auto B2B Agent/ }).first().click({ timeout: 30000 });
  await page.getByRole('button', { name: 'Continue' }).last().click();
}
await page.getByRole('button', { name: 'Transfer', exact: true }).click({ timeout: 60000 });
await page.getByPlaceholder('Enter city').click(); await page.keyboard.type('Dubai', { delay: 50 });
await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30000 }); await page.waitForTimeout(1500);
for (const [i, which] of [[0, 'pickup'], [1, 'drop-off']]) {
  const inp = page.locator('main input:visible').nth(1 + i);
  await inp.click(); await page.waitForTimeout(1500);
  const opts = (await page.getByRole('option').allInnerTexts()).map(clean);
  console.log(`3. ${which} options:`, JSON.stringify(opts.slice(0, 15)));
  if (opts.length) await page.getByRole('option').first().click();
}
const day = new Date(Date.now() + 30 * 864e5);
await page.getByPlaceholder('DD MMM YYYY').click();
if (day.getMonth() !== new Date().getMonth()) await page.getByRole('button', { name: 'Next month' }).click();
await page.getByRole('gridcell', { name: String(day.getDate()), exact: true }).first().click();
await page.getByRole('button', { name: 'Search Transfers' }).click(); await page.waitForTimeout(20000);
console.log('3. transfer screen:', clean(await page.locator('main').innerText()).slice(0, 1500));
console.log('3. transfer API:', tresp ? `${tresp.status} req=${tresp.req} body=${tresp.body.slice(0, 1500)}` : '(no response)');
await page.screenshot({ path: 'screenshots/supplier-effects/search-transfer-results.png', fullPage: true });
await browser.close();
