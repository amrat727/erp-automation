// Helper (READ-ONLY): lists every Sponsored Offer row with its action buttons and how they are built (saves BLOCKED).
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.goto('/portal-cms/offers');
await page.locator('button[aria-label^="Open "]').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(2500);
const rows = await page.locator('button[aria-label^="Open "]').evaluateAll(bs => bs.map(b => ({ name: b.getAttribute('aria-label'), siblings: [...b.parentElement.children].map(c => `${c.tagName}[${c.getAttribute('aria-label') || ''}|${(c.innerText || '').trim().slice(0, 20)}]`) })));
console.log(JSON.stringify(rows, null, 1));
const first = page.locator('button[aria-label^="Open "]').first();
await first.hover();
console.log('PUBLISH/UNPUBLISH/DELETE visible on hover:', JSON.stringify(await first.locator('xpath=..').locator('button').evaluateAll(bs => bs.map(b => [b.getAttribute('aria-label'), b.innerText.trim(), getComputedStyle(b).opacity, b.offsetParent !== null]))));
await browser.close();
