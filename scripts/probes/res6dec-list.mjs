// 6 Dec 2026 (READ-ONLY): capture the redesigned Reservation list (/reservations) to update reservation-ui.spec.ts. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/reservations');
await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
await page.screenshot({ path: 'screenshots/res6dec/list.png', fullPage: true });
console.log('HEADING:', JSON.stringify(await page.getByRole('heading').allInnerTexts()));
console.log('BUTTONS:', JSON.stringify((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean)));
console.log('TABS:', JSON.stringify((await page.getByRole('tab').allInnerTexts()).map(clean)));
const ths = await page.locator('main thead th:visible').evaluateAll(els => els.map(th => ({
  text: th.innerText.replace(/[\s​]+/g, ' ').trim(),
  aria: [...th.querySelectorAll('[role],input,button')].map(e => `${e.tagName.toLowerCase()}[role=${e.getAttribute('role')}][aria-label=${e.getAttribute('aria-label')}][ph=${e.getAttribute('placeholder')}][type=${e.getAttribute('type')}]`).slice(0, 6),
})));
console.log('HEADERS:', JSON.stringify(ths, null, 1));
for (const name of ['Status', 'Type', 'Active']) {
  const ch = page.getByRole('columnheader', { name: new RegExp('^' + name) });
  console.log(name, 'combos:', await ch.getByRole('combobox').count(), 'textboxes:', await ch.getByRole('textbox').count(), 'buttons:', await ch.getByRole('button').count());
  const c = ch.getByRole('combobox').first();
  if (await c.count()) { await c.click(); await page.waitForTimeout(800); console.log('  options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean))); await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
}
const rows = await page.locator('main tbody tr:visible').evaluateAll(rs => rs.slice(0, 6).map(r => [...r.querySelectorAll('td')].map(td => td.innerText.replace(/[\s​]+/g, ' ').trim())));
console.log('ROWS:', JSON.stringify(rows, null, 1));
const r3 = page.locator('main tbody tr:visible').filter({ hasText: '000003' });
console.log('R3 checkboxes:', JSON.stringify(await r3.locator('input[type=checkbox]').evaluateAll(es => es.map(e => ({ aria: e.getAttribute('aria-label'), checked: e.checked, name: e.name })))));
console.log('RANGE:', JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts()));
console.log('MAIN TEXT (head):', clean(await page.locator('main').innerText()).slice(0, 700));
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
