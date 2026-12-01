// Helper (not a test): READ-ONLY - opens every Portal CMS "Add ..." form and lists its fields (saves BLOCKED, nothing saved).
import { open, text, buttons, SHOTS } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
const forms = [['offers','Add Sponsored Offer'],['deals','Add Deal Card'],['slider','Add Login Photo'],['checkout','Add Field'],['storefront','Add Slide'],['emails','Add Email Template'],['documents','Add Document']];
for (const [s, btn] of forms) {
  await page.goto(`/portal-cms/${s}`);
  await page.getByRole('button', { name: btn }).first().waitFor({ timeout: 90000 }).catch(() => console.log('no button', btn));
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: btn }).first().click().catch(() => {});
  await page.waitForTimeout(2500);
  const d = page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last();
  console.log(`\n=== ${s} / ${btn} ===`);
  console.log('TEXT', (await d.innerText().catch(() => 'none')).replace(/\s+/g, ' ').slice(0, 1100));
  console.log('INPUTS', JSON.stringify(await d.locator('input, textarea').evaluateAll(es => es.map(e => [e.type, e.getAttribute('aria-label') || e.placeholder || e.name || e.value]))));
  console.log('BUTTONS', JSON.stringify(await buttons(page, '.MuiDialog-paper:visible, .MuiDrawer-paper:visible')));
}
console.log('\nBLOCKED', log.length);
await browser.close();
