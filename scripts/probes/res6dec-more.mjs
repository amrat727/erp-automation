// 6 Dec 2026 (READ-ONLY): Reservation new build - header icons, history, Documents options, accounting sub-tabs, list filters/columns. Saves blocked (probe-lib).
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(15000);
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const S = 'screenshots/res6dec/';
const safe = async (label, fn) => { try { await fn(); } catch (e) { console.log('!! ' + label + ': ' + e.message.split('\n')[0]); } };
const rangeTxt = async () => JSON.stringify(await page.getByText(/\d+–\d+ of \d+/).allInnerTexts());

await page.goto('/reservations/3'); await page.waitForTimeout(9000);
console.log('HEADER ICON LABELS:', JSON.stringify(await page.locator('main button:visible, main [role=button]:visible').evaluateAll(es => es.filter(e => !e.innerText.trim()).map(e => (e.getAttribute('aria-label') || '') + '/' + (e.getAttribute('title') || '') + '/' + (e.querySelector('svg')?.getAttribute('data-testid') || '')))));
await safe('history', async () => {
  const h = page.locator('main button:has(svg[data-testid*=History]), main [aria-label*=istory i]').first();
  await h.click(); await page.waitForTimeout(4000);
  console.log('HISTORY PANEL:', clean(await page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible, .MuiPopover-paper:visible').last().innerText()).slice(0, 1500));
  console.log('  raw json:', await page.getByText(/"itemId"/).count(), 'internal ids:', await page.getByText(/-9223372036854\d+/).count());
  await page.screenshot({ path: S + 'history.png' }); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
});
await safe('documents', async () => {
  await page.getByRole('button', { name: 'Documents', exact: true }).click(); await page.waitForTimeout(2000);
  const d = page.locator('[role=dialog]:visible').last();
  console.log('DOC combos:', await d.getByRole('combobox').count());
  for (let i = 0; i < await d.getByRole('combobox').count(); i++) {
    await safe('doc ' + i, async () => { await d.getByRole('combobox').nth(i).click(); await page.waitForTimeout(1000);
      console.log('DOC combo ' + i + ' options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean))); await page.keyboard.press('Escape'); await page.waitForTimeout(500); });
  }
  console.log('DOC buttons disabled:', JSON.stringify(await d.locator('button').evaluateAll(bs => bs.map(b => b.innerText.trim() + ':' + b.disabled))));
  await d.getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(800);
  console.log('doc dialog closed:', (await page.locator('[role=dialog]:visible').count()) === 0);
});
await safe('accounting', async () => {
  await page.getByRole('tab', { name: /^Accounting/ }).click(); await page.waitForTimeout(3000);
  for (const t of [/^Payable/, /^Transactions/]) {
    await page.getByRole('tab', { name: t }).click(); await page.waitForTimeout(2500);
    const tb = await page.locator('main table:visible').evaluateAll(ts => ts.map(t => ({ head: [...t.querySelectorAll('thead th')].map(x => x.innerText.trim()), rows: [...t.querySelectorAll('tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()) })).filter(t => !t.head.includes('Ref')));
    console.log('ACC ' + t + ':', JSON.stringify(tb));
    const all = clean(await page.locator('main').innerText()); const i = all.lastIndexOf('Accounting');
    console.log('  text:', all.slice(i, i + 700));
    await page.screenshot({ path: S + 'acc-' + String(t).replace(/\W/g, '') + '.png' });
  }
});
// LIST
await page.goto('/reservations'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
await safe('ref filter', async () => {
  const th = page.locator('main thead th').filter({ hasText: /^Ref/ }).first();
  console.log('Ref th html:', (await th.innerHTML()).replace(/class="[^"]*"/g, '').slice(0, 1200));
  await th.locator('[role=button]').first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: S + 'ref-click.png' });
  console.log('visible inputs after click:', JSON.stringify(await page.locator('input:visible').evaluateAll(es => es.map(e => e.placeholder + '|' + (e.getAttribute('role') || '')))));
});
await safe('ref type', async () => {
  await page.getByPlaceholder('Search ref').fill('000003'); await page.waitForTimeout(3500);
  console.log('rows:', JSON.stringify(await page.locator('main tbody tr:visible').evaluateAll(rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()))));
  console.log('R3 switch:', JSON.stringify(await page.locator('main tbody tr:visible').filter({ hasText: '000003' }).locator('input').evaluateAll(es => es.map(e => ({ aria: e.getAttribute('aria-label'), role: e.getAttribute('role'), checked: e.checked })))));
});
await page.keyboard.press('Escape');
await safe('status filter', async () => {
  const th = page.locator('main thead th').filter({ hasText: /^Status/ }).first();
  await th.locator('[role=button]').first().click(); await page.waitForTimeout(1000);
  await page.screenshot({ path: S + 'status-click.png' });
  const c = page.locator('[role=combobox]:visible'); console.log('status combos visible:', await c.count());
  await c.last().click(); await page.waitForTimeout(800);
  console.log('STATUS options:', JSON.stringify((await page.getByRole('option').allInnerTexts()).map(clean)));
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
});
await safe('columns', async () => {
  await page.getByRole('button', { name: 'Columns' }).click(); await page.waitForTimeout(1200); await page.screenshot({ path: S + 'columns.png' });
  console.log('COLUMNS:', clean(await page.locator('.MuiPopover-paper:visible, .MuiMenu-paper:visible, [role=menu]:visible, [role=dialog]:visible').last().innerText()));
  await page.keyboard.press('Escape');
});
await page.goto('/reservations'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(2500);
for (const q of ['Arriving Today', 'Arriving in 7 Days', 'Travelling Now', 'Storefront', 'All']) await safe(q, async () => {
  await page.getByRole('button', { name: q, exact: true }).click(); await page.waitForTimeout(3500);
  console.log('QUICK ' + q + ':', await rangeTxt(), JSON.stringify(await page.locator('main tbody tr:visible').evaluateAll(rs => rs.slice(0, 12).map(r => [...r.querySelectorAll('td')].slice(0, 6).map(td => td.innerText.trim()).join('|')))));
});
console.log('BLOCKED WRITES:', JSON.stringify(log));
await browser.close();
