// Helper (not a test): READ-ONLY - the button / placeholder / status wording on the supplier screens of today's build,
// to tell renamed controls (test drift) from missing ones. Every save is blocked.
//   node scripts/probes/probe-supplier-labels.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
fs.mkdirSync('screenshots/supplier-labels', { recursive: true });
const dump = async (tag) => {
  await page.waitForTimeout(2500);
  const buttons = (await page.locator('main button:visible, [role=dialog] button:visible').evaluateAll(els => els.map(e => (e.innerText || e.getAttribute('aria-label') || '').trim()))).filter(Boolean);
  const ph = await page.locator('main input:visible, main textarea:visible, [role=dialog] input:visible').evaluateAll(els => els.map(e => `${e.placeholder || e.getAttribute('aria-label') || e.name || e.type}${e.maxLength > 0 ? ' max=' + e.maxLength : ''}`));
  const tabs = await page.getByRole('tab').allInnerTexts();
  console.log(`\n[${tag}] buttons: ${JSON.stringify([...new Set(buttons.map(clean))].slice(0, 60))}`);
  console.log(`[${tag}] inputs: ${JSON.stringify(ph.slice(0, 40))}`);
  if (tabs.length) console.log(`[${tag}] tabs: ${JSON.stringify(tabs.map(clean))}`);
  await page.screenshot({ path: `screenshots/supplier-labels/${tag}.png`, fullPage: true });
};
const go = async (url, tag) => { await page.goto(url); await page.locator('main').waitFor(); await page.waitForTimeout(5000); await dump(tag); };
const click = async (re, tag) => { try { await page.locator('main button:visible, [role=dialog] button:visible').filter({ hasText: re }).first().click({ timeout: 15000 }); await dump(tag); } catch (e) { console.log(`[${tag}] could not click ${re}: ${e.message.slice(0, 80)}`); } };

await go('/suppliers', 'list');
await click(/audit|history/i, 'list-audit'); await page.keyboard.press('Escape');
await go('/suppliers', 'list2');
await click(/add supplier|new supplier|^add$/i, 'add-form');
await click(/^create/i, 'add-form-empty-save');
console.log('[add-form-empty-save] text:', clean(await page.locator('main').innerText()).slice(0, 900));

await go('/suppliers/18/contacts', 'contacts');
await click(/contact/i, 'contacts-add');
await go('/suppliers/18/financials', 'financials');
await click(/currency/i, 'financials-add-currency'); await page.keyboard.press('Escape');
await go('/suppliers/18/overview', 'overview');
await click(/^edit$/i, 'overview-edit');
console.log('[overview-edit] text:', clean(await page.locator('main').innerText()).slice(0, 1200));

await go('/suppliers/18/products', 'products');
for (const p of ['Hotel', 'Excursion', 'Private transfer']) {
  const tag = 'products-' + p.toLowerCase().replace(/\W+/g, '-');
  try { await page.locator('main').getByText(p, { exact: true }).first().click({ timeout: 10000 }); await dump(tag); }
  catch (e) { console.log(`[${tag}] not found: ${e.message.slice(0, 60)}`); }
  await click(/^add|room|product/i, tag + '-add');
  await page.goto('/suppliers/18/products'); await page.waitForTimeout(4000);
}
await go('/contracts', 'contracts');
console.log('\nblocked (nothing saved):', JSON.stringify(log));
await browser.close();
