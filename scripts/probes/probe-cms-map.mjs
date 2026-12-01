// Helper (not a test): READ-ONLY map of every Portal CMS screen (saves BLOCKED, nothing typed).
import { open, text, buttons } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log });
const screens = ['overview','offers','deals','slider','listing','packages','documents','checkout','emails','scheduler','storefront'];
for (const s of screens) {
  await page.goto(`/portal-cms/${s}`);
  await page.locator('main h1, main h2, main [role=heading]').first().waitFor({ timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(4000);
  console.log(`\n=== ${s} ===`);
  console.log('TABS', JSON.stringify((await page.getByRole('tab').allInnerTexts()).map(t => t.replace(/\s+/g, ' '))));
  console.log('BUTTONS', JSON.stringify(await buttons(page)));
  console.log('TEXT', (await text(page)).slice(0, 900));
}
console.log('\nBLOCKED', log.length);
await browser.close();
