// Helper (READ-ONLY): Company "Sandbox" > Portal tab - the portal domains the CMS content is published to.
import { open, text } from '../lib/probe-lib.mjs';
const { browser, page } = await open();
await page.goto('/companies/2'); await page.getByRole('tab', { name: 'Portal' }).click({ timeout: 90000 }); await page.waitForTimeout(4000);
console.log((await text(page)).slice(0, 1500));
await browser.close();
