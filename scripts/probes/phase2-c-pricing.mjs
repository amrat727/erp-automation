// Phase 2 C (10 Dec): on restriction group 38 turn Sell > Show ON (Cost stays off, Sell Edit stays off) and record what is saved.
import { open, text } from '../lib/probe-lib.mjs';
const WRITE = process.argv.includes('--write'), SH = process.env.SHOTS || '.';
const log = []; const { browser, page } = await open({ log, allowWrites: WRITE });
page.on('response', async r => { const q = r.request(); if (['POST', 'PUT', 'PATCH'].includes(q.method()) && /restriction|pricing/i.test(r.url())) console.log('CALL', r.status(), q.method(), r.url().split('/pilot')[1], (q.postData() || '').slice(0, 300), '=>', (await r.text().catch(() => '')).slice(0, 200)); });
try {
  await page.goto('/restrictions/38'); await page.waitForTimeout(12000);
  const card = page.locator('main').getByText('Pricing access', { exact: true }).locator('xpath=ancestor::*[.//text()[normalize-space(.)="Sell"]][1]');
  console.log('CARD', (await card.innerText()).replace(/\s+/g, ' '));
  const sw = await card.locator('input[type=checkbox]').evaluateAll(els => els.map((e, i) => `${i}:${e.getAttribute('aria-label') || e.name || ''}:${e.checked}:${e.disabled}`)); console.log('SWITCHES', JSON.stringify(sw));
  // order on screen: Cost Show, Cost Edit, Sell Show, Sell Edit
  await card.locator('input[type=checkbox]').nth(2).click({ force: true }); await page.waitForTimeout(4000);
  console.log('AFTER CLICK', JSON.stringify(await card.locator('input[type=checkbox]').evaluateAll(els => els.map(e => e.checked))));
  console.log('BUTTONS', JSON.stringify((await page.locator('main button:visible').allInnerTexts()).map(s => s.trim()).filter(Boolean).slice(0, 30)));
  const save = page.locator('main').getByRole('button', { name: /^Save/ }).first();
  if (await save.isVisible().catch(() => false)) { await save.click(); await page.waitForTimeout(5000); }
  await page.reload(); await page.waitForTimeout(12000);
  const card2 = page.locator('main').getByText('Pricing access', { exact: true }).locator('xpath=ancestor::*[.//text()[normalize-space(.)="Sell"]][1]');
  console.log('AFTER RELOAD', JSON.stringify(await card2.locator('input[type=checkbox]').evaluateAll(els => els.map(e => e.checked))));
  await page.screenshot({ path: `${SH}/C-pricing.png`, fullPage: true });
} finally { console.log('WRITES', JSON.stringify(log.filter(x => /SENT|BLOCKED/.test(x)).slice(0, 10))); await browser.close(); }
