// READ-ONLY probe (10 Dec 2026 validation, DMC company): reservation list columns (KAN-213), itinerary nights (KAN-210),
// Documents types (KAN-212), Audit History with money entries (KAN-223). Every save is blocked (probe-lib).
//   SHOTS=<folder> node scripts/probes/val10dec-reservations.mjs <stayResId> <moneyResId>
import { open, text } from '../lib/probe-lib.mjs';

const [stayId = '451', moneyId = '452'] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || '.';
const log = [];
const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const shot = n => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
const opts = async () => (await page.getByRole('option').allInnerTexts()).map(clean);

// KAN-213: list headers + Columns menu
await page.goto('/reservations');
await page.locator('main tbody tr').first().waitFor({ timeout: 90000 });
await page.waitForTimeout(2000);
console.log('LIST HEADERS:', JSON.stringify((await page.locator('main thead th').allInnerTexts()).map(clean).filter(Boolean)));
await page.getByRole('button', { name: 'Columns' }).first().click().catch(e => console.log('no Columns button', e.message));
await page.waitForTimeout(1500);
console.log('COLUMNS MENU:', clean(await page.locator('[role=menu]:visible, [role=dialog]:visible, .MuiPopover-paper:visible').last().innerText().catch(() => '')));
await shot('KAN-213-columns-menu');
await page.keyboard.press('Escape');

// KAN-210 / 212: a reservation with multi-night hotel stays
for (const id of [stayId, '457', '455']) {
  await page.goto(`/reservations/${id}`);
  await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.locator('main').getByRole('tab', { name: /^Itinerary/ }).first().click();
  await page.waitForTimeout(3500);
  const rows = (await page.locator('main table:visible tbody tr, main [role=row]:visible').allInnerTexts()).map(clean).filter(Boolean);
  console.log(`\nRES ${id} ITINERARY ROWS:\n  ` + rows.slice(0, 12).join('\n  '));
  await shot(`KAN-210-itinerary-${id}`);
  // Documents dialog: products list (booked stays) + document types
  await page.locator('main').getByRole('button', { name: 'Documents', exact: true }).filter({ visible: true }).first().click();
  const d = page.locator('[role=dialog]:visible').last();
  await d.waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await d.getByRole('combobox').nth(0).click(); const types = await opts(); await page.keyboard.press('Escape');
  await d.getByRole('combobox').nth(1).click(); const prods = await opts(); await page.keyboard.press('Escape');
  console.log(`RES ${id} DOC TYPES: ${JSON.stringify(types)}`);
  console.log(`RES ${id} DOC PRODUCTS: ${JSON.stringify(prods)}`);
  if (id === stayId) await shot('KAN-212-document-types');
  await d.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => page.keyboard.press('Escape'));
}

// KAN-223: Audit History of a reservation with receipts / supplier payments
await page.goto(`/reservations/${moneyId}`);
await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 90000 });
await page.waitForTimeout(2500);
await page.locator(`main [aria-label="Audit History"]:visible`).first().click();
const panel = page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible').last();
await panel.waitFor({ timeout: 20000 });
await page.waitForTimeout(4000);
console.log(`\nRES ${moneyId} AUDIT HISTORY:\n` + clean(await panel.innerText()).slice(0, 3000));
await shot('KAN-223-audit-history');
console.log('\nblocked/sent:', log);
await browser.close();
