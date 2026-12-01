// Retest 27 Nov 2026 (READ-ONLY, every save blocked): Package KAN-100 / 120 / 121, Enquiries KAN-101 / 126 / 158.
//   node scripts/probes/rt27-package-crm.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const D = 'screenshots/rt27'; fs.mkdirSync(D, { recursive: true });
const shot = n => page.screenshot({ path: `${D}/${n}.png`, fullPage: true });
const btns = async () => [...new Set((await page.locator('main button:visible, [role=dialog] button:visible').allInnerTexts()).map(clean).filter(Boolean))];
const msgs = async () => (await page.locator('main .Mui-error:visible, [role=dialog] .Mui-error:visible, main [class*=error]:visible, [role=alert]:visible').allInnerTexts()).map(clean).filter(Boolean);

// ---- Package list (KAN-100 "Add Package"), bundles (KAN-121), empty Save (KAN-120)
await page.goto('/packages'); await page.waitForTimeout(7000);
console.log('PKG list title/buttons:', clean(await page.locator('main').innerText()).slice(0, 200), '|', JSON.stringify(await btns()));
await shot('KAN-100-package-list');
const addPkg = page.locator('main button:visible').filter({ hasText: /^(Add Package|Add New|New Package)$/i }).first();
await addPkg.click().catch(e => console.log('add pkg click', e.message.slice(0, 60)));
await page.waitForTimeout(3000);
console.log('PKG after Add:', clean(await page.locator('main, [role=dialog]').last().innerText()).slice(0, 400), '|', JSON.stringify(await btns()));
const manual = page.getByText(/^Manual/).first();
if (await manual.isVisible().catch(() => false)) { await manual.click(); await page.waitForTimeout(3000); }
const save = page.locator('main button:visible, [role=dialog] button:visible').filter({ hasText: /^(Save|Save Package|Create Package)$/i }).last();
console.log('PKG form buttons:', JSON.stringify(await btns()));
await save.click().catch(() => {}); await page.waitForTimeout(2500);
console.log('PKG empty save messages:', JSON.stringify(await msgs()));
await shot('KAN-120-package-empty-save');
await page.goto('/packages'); await page.waitForTimeout(6000);
await page.getByRole('tab', { name: /Bundles/i }).first().click().catch(() => page.getByText(/^Bundles$/).first().click().catch(() => {}));
await page.waitForTimeout(3000);
console.log('BUNDLES buttons:', JSON.stringify(await btns()));
await page.locator('main button:visible').filter({ hasText: /^(Add Bundle|New Bundle|New bundle)$/ }).first().click().catch(e => console.log('add bundle', e.message.slice(0, 60)));
await page.waitForTimeout(3000);
console.log('BUNDLE form title/buttons:', clean(await page.locator('main').innerText()).slice(0, 150), '|', JSON.stringify(await btns()));
await shot('KAN-121-add-bundle');

// ---- Enquiries (KAN-101 list like Core, KAN-158 Title Case, KAN-126 email check)
await page.goto('/enquiries'); await page.waitForTimeout(7000);
console.log('ENQ list:', clean(await page.locator('main').innerText()).slice(0, 500));
console.log('ENQ buttons:', JSON.stringify(await btns()));
console.log('ENQ inputs:', JSON.stringify(await page.locator('main input:visible').evaluateAll(e => e.map(x => x.placeholder || x.getAttribute('aria-label') || x.type))));
await shot('KAN-101-enquiries-list');
await page.locator('main button:visible').filter({ hasText: /^(Add Enquiry|New Enquiry|New enquiry)$/ }).first().click().catch(e => console.log('add enq', e.message.slice(0, 60)));
await page.waitForTimeout(3000);
console.log('ENQ form buttons:', JSON.stringify(await btns()));
const email = page.locator('main input[type=email]:visible, [role=dialog] input[type=email]:visible').or(page.getByPlaceholder(/e-?mail/i)).first();
if (await email.isVisible().catch(() => false)) { await email.fill('abc'); await email.blur(); }
await page.locator('main button:visible, [role=dialog] button:visible').filter({ hasText: /^(Save|Create Enquiry|Create enquiry)$/ }).last().click().catch(() => {});
await page.waitForTimeout(2500);
console.log('ENQ messages with email "abc":', JSON.stringify(await msgs()));
await shot('KAN-126-enquiry-email-abc');
console.log('requests blocked (nothing saved):', JSON.stringify(log));
await browser.close();
