// Retest 27 Nov 2026 (READ-ONLY, every save blocked):
//  KAN-111 Portal CMS "New Offer" empty save -> a message under every required field (no single banner)
//  KAN-112 Portal CMS document with no Name -> "Name is required", nothing sent
//  KAN-125 Reservation history shows readable fields, not raw JSON
//  KAN-137 Journal voucher empty "Post Journal" / "Save" -> says which fields are missing
//  KAN-165 Core > Status audit history lists the changes
//   node scripts/probes/rt27-misc.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const D = 'screenshots/rt27'; fs.mkdirSync(D, { recursive: true });
const shot = n => page.screenshot({ path: `${D}/${n}.png`, fullPage: true });
const btns = async () => [...new Set((await page.locator('main button:visible, [role=dialog] button:visible').allInnerTexts()).map(clean).filter(Boolean))];
const msgs = async () => [...new Set((await page.locator('main .Mui-error:visible, [role=dialog] .Mui-error:visible, main p[class*=error]:visible, [role=alert]:visible, main [class*=helper]:visible').allInnerTexts()).map(clean).filter(Boolean))];
const click = async re => page.locator('main button:visible, [role=dialog] button:visible').filter({ hasText: re }).last().click({ timeout: 15000 }).then(() => true).catch(e => { console.log('   click failed', String(re), e.message.slice(0, 60)); return false; });
const step = async (name, fn) => { try { await fn(); } catch (e) { console.log(`${name} ERROR ${e.message.slice(0, 150)}`); } };

if (0) await step('KAN-111', async () => {
  await page.goto('/portal-cms/offers'); await page.waitForTimeout(6000);
  console.log('KAN-111 offers buttons:', JSON.stringify(await btns()));
  await click(/^(New Offer|Add Offer|New Sponsored Offer|Add Sponsored Offer)$/i); await page.waitForTimeout(3000);
  console.log('KAN-111 form buttons:', JSON.stringify(await btns()));
  await click(/^(Save|Save Draft|Save draft|Create)$/i); await page.waitForTimeout(2500);
  console.log('KAN-111 empty save messages:', JSON.stringify(await msgs()));
  await shot('KAN-111-offer-empty-save');
});
await step('KAN-112', async () => {
  await page.goto('/portal-cms/documents'); await page.waitForTimeout(6000);
  console.log('KAN-112 documents buttons:', JSON.stringify(await btns()));
  await click(/^(New Document|Add Document)$/i); await page.waitForTimeout(3000);
  console.log('KAN-112 form:', page.url(), clean(await page.locator('main').innerText()).slice(0, 500), JSON.stringify(await btns()));
  await page.evaluate(() => { const i = [...document.querySelectorAll('input, textarea')].find(e => e.offsetParent && e.value === 'Itinerary'); if (i) i.setAttribute('data-qa', 'docname'); });
  console.log('KAN-112 inputs:', JSON.stringify(await page.locator('input:visible, textarea:visible').evaluateAll(es => es.map(e => (e.getAttribute('aria-label') || e.placeholder || e.name || e.type) + '=' + e.value).slice(0, 25))));
  await page.screenshot({ path: 'screenshots/rt27/KAN-112-add-document.png' });
  const nameBox = page.locator('input[aria-label="Name"]:visible').first();
  console.log('KAN-112 first input value:', await nameBox.inputValue().catch(() => '?'), '| placeholder:', await nameBox.getAttribute('placeholder').catch(() => '?'));
  await nameBox.fill(''); await nameBox.blur(); await page.waitForTimeout(500);
  const before = log.length;
  await click(/^(Save Draft|Save|Create|Save Document)$/i); await page.waitForTimeout(2500);
  console.log('KAN-112 empty save messages:', JSON.stringify(await msgs()), '| requests tried:', JSON.stringify(log.slice(before)));
  await shot('KAN-112-document-empty-save');
});
if (0) await step('KAN-125', async () => {
  await page.goto('/reservations/3'); await page.getByRole('tab', { name: /^History/ }).first().click({ timeout: 90000 }); await page.waitForTimeout(4000);
  const t = clean(await page.locator('main').innerText());
  const h = t.slice(t.lastIndexOf('History'));
  console.log('KAN-125 history:', h.slice(0, 1500));
  console.log('KAN-125 raw JSON seen:', /[{[]\s*"\w+"\s*:/.test(h));
  await shot('KAN-125-reservation-history');
});
if (0) await step('KAN-137', async () => {
  await page.goto('/journals'); await page.waitForTimeout(6000);
  if (/not found/i.test(await page.locator('main').innerText())) { await page.goto('/accounts/journal-vouchers'); await page.waitForTimeout(6000); }
  console.log('KAN-137 url / buttons:', page.url(), JSON.stringify(await btns()));
  await click(/^(Add Journal|Add Journal Voucher|New Journal Voucher|New journal voucher|Add)$/i); await page.waitForTimeout(3000);
  const post = page.locator('main button:visible, [role=dialog] button:visible').filter({ hasText: /^(Post Journal|Save|Post)$/i }).last();
  console.log('KAN-137 form buttons:', JSON.stringify(await btns()), '| Post/Save enabled:', await post.isEnabled().catch(() => 'n/a'));
  await post.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(2500);
  console.log('KAN-137 empty save messages:', JSON.stringify(await msgs()));
  await shot('KAN-137-journal-empty-save');
});
if (0) await step('KAN-165', async () => {
  await page.goto('/status'); await page.waitForTimeout(6000);
  if (/not found/i.test(await page.locator('main').innerText())) { await page.goto('/statuses'); await page.waitForTimeout(6000); }
  console.log('KAN-165 url:', page.url());
  await click(/^Audit History$/i); await page.waitForTimeout(4000);
  const d = page.getByRole('dialog').last();
  console.log('KAN-165 audit:', clean(await d.innerText().catch(() => page.locator('main').innerText())).slice(0, 700));
  await shot('KAN-165-status-audit');
});
console.log('\nrequests blocked (nothing saved):', JSON.stringify(log));
await browser.close();
