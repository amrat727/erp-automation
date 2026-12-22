// WRITE helper for the 22 Dec Accounts validation (user OK "OK accounts, start"). Posts through the ERP SCREENS like a user.
import { open } from '../../scripts/lib/probe-lib.mjs';
import fs from 'fs';
export const BOOK = 'reports/Accounts-Validation/expected-book.json';
export const book = () => (fs.existsSync(BOOK) ? JSON.parse(fs.readFileSync(BOOK, 'utf8')) : []);
export const addToBook = e => { const b = book(); b.push({ ...e, at: new Date().toISOString() }); fs.writeFileSync(BOOK, JSON.stringify(b, null, 1)); };
export const shot = (page, n) => page.screenshot({ path: `reports/Accounts-Validation/shots/${n}.png`, fullPage: true, timeout: 60000 }).catch(() => {});
export async function session() { const log = []; const o = await open({ allowWrites: true, log }); o.page.setDefaultTimeout(45000); return { ...o, log }; }
export async function typeDate(page, input, ddMmmYyyy) {
  await input.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace');
  await input.pressSequentially(ddMmmYyyy, { delay: 60 }); await page.waitForTimeout(500);
  const v = await input.inputValue(); if (v !== ddMmmYyyy) throw Error(`date typed "${ddMmmYyyy}" but field shows "${v}"`);
}
export async function pick(page, combo, q, optRe) {
  await combo.click(); await combo.fill(''); await combo.pressSequentially(q, { delay: 50 }); await page.waitForTimeout(2500);
  const o = page.getByRole('option').filter({ hasText: optRe ?? q }).first(); await o.click(); await page.waitForTimeout(500);
}
/** Journal voucher through Finance > Transactions > Journals > Add Journal Voucher */
export async function postJournal(page, { key, date, narration, reference, lines }) {
  await page.goto('/journals'); await page.waitForTimeout(8000);
  await page.getByRole('button', { name: 'Add Journal Voucher' }).click(); await page.waitForTimeout(4000);
  const d = page.locator('[role=dialog]').last();
  await typeDate(page, d.getByPlaceholder('DD MMM YYYY').first(), date);
  await d.getByPlaceholder('Enter narration').fill(narration);
  if (reference) await d.getByPlaceholder('Enter reference').fill(reference);
  while ((await d.getByRole('combobox').count()) < lines.length) { await d.getByRole('button', { name: 'Add Line' }).click(); await page.waitForTimeout(500); }
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i]; const combo = d.getByRole('combobox').nth(i);
    await pick(page, combo, L.acc, new RegExp('^' + L.acc + ' '));
    const row = combo.locator('xpath=ancestor::tr[1]');
    const rowInputs = (await row.count()) ? row : combo.locator('xpath=ancestor::*[.//input[@type="number"]][1]');
    const texts = rowInputs.locator('input[type=text]:not([role=combobox])'); if (L.desc && await texts.count()) await texts.first().fill(L.desc);
    const nums = rowInputs.locator('input[type=number]');
    if (L.dr) await nums.nth(0).fill(String(L.dr)); if (L.cr) await nums.nth(1).fill(String(L.cr));
  }
  await page.waitForTimeout(800); await d.screenshot({ path: `reports/Accounts-Validation/shots/p1-${key}-form.png` }).catch(() => {});
  const formText = (await d.innerText()).replace(/\s+/g, ' ');
  const resP = page.waitForResponse(r => /\/accounts\/journals(\?|$)/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 });
  await d.getByRole('button', { name: 'Post Journal' }).click();
  const res = await resP; const body = await res.text(); let j; try { j = JSON.parse(body); } catch { j = body; }
  await page.waitForTimeout(5000); await shot(page, `p1-${key}-after`);
  const h = j?.journal?.header ?? j?.header ?? j; 
  return { status: res.status(), number: h?.number, id: h?.id, body: typeof j === 'string' ? j.slice(0, 500) : JSON.stringify(j).slice(0, 800), formText: formText.slice(0, 800), after: (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300) };
}
// Report range picker (div "01 Jan 2026 – 23 Dec 2026"): set FROM 01 Jan 2026 and TO 31 Dec 2026 by clicking the calendar
export async function setRangeYear(page, toDay = 31) {
  const b = page.locator('main').getByText(/\d{2} \w{3} \d{4} – \d{2} \w{3} \d{4}/).first(); await b.click(); await page.waitForTimeout(2000);
  const pop = page.locator('.MuiPopover-paper:visible, .MuiPopper-root:visible').last();
  const lbl = async () => (await pop.innerText()).replace(/\s+/g, ' ');
  // go back to January 2026 if not shown
  for (let i = 0; i < 24 && !/January 2026/.test(await lbl()); i++) await pop.getByRole('button', { name: /previous/i }).first().click().catch(() => {});
  await pop.getByRole('button', { name: /^1$/ }).or(pop.getByRole('gridcell', { name: /^1$/ })).first().click(); await page.waitForTimeout(500);
  for (let i = 0; i < 24 && !/December 2026/.test(await lbl()); i++) { await pop.getByRole('button', { name: /next/i }).first().click(); await page.waitForTimeout(200); }
  await pop.getByRole('button', { name: new RegExp('^' + toDay + '$') }).or(pop.getByRole('gridcell', { name: new RegExp('^' + toDay + '$') })).last().click(); await page.waitForTimeout(500);
  const t = await lbl(); await pop.getByRole('button', { name: 'Apply' }).click(); await page.waitForTimeout(1000);
  return t.slice(0, 80);
}
