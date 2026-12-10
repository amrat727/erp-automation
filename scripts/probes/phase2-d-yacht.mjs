// Phase 2 D (10 Dec 2026, DMC, approved): supplier "Al Bahar Yacht Charters LLC" (AED + USD), one USD Dhow Cruise contract,
// then remove USD and check the contract moves to Provisional (KAN-73).  Steps run one at a time:
//   look | create --write | ...
import { open, text, buttons } from '../lib/probe-lib.mjs';
const STEP = process.argv[2] || 'look', WRITE = process.argv.includes('--write'), SH = process.env.SHOTS || '.';
const NAME = 'Al Bahar Yacht Charters LLC';
const log = []; const { browser, page } = await open({ log, allowWrites: WRITE });
page.on('response', async r => { const q = r.request(); if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(q.method()) && /\/pilot\//.test(r.url()) && !/negotiate|auth/.test(r.url())) console.log('CALL', r.status(), q.method(), r.url().split('/pilot')[1], (q.postData() || '').slice(0, 1500), '=>', (await r.text().catch(() => '')).slice(0, 400)); });
const shot = n => page.screenshot({ path: `${SH}/D-${n}.png`, fullPage: true });
const fields = async (sel = 'main') => JSON.stringify(await page.locator(`${sel} input:visible, ${sel} textarea:visible`).evaluateAll(els => els.map(e => `${e.type}|${e.labels?.[0]?.innerText?.trim() || e.placeholder || e.getAttribute('aria-label') || ''}|${e.required}|${e.value}`)));
try {
  if (STEP === 'look') {
    await page.goto('/suppliers'); await page.waitForTimeout(10000);
    await page.locator('main').getByRole('button', { name: /^Add/ }).first().click(); await page.waitForTimeout(6000);
    console.log('FORM', (await text(page)).slice(0, 2500)); console.log('FIELDS', await fields()); console.log('BUTTONS', JSON.stringify(await buttons(page)));
    await shot('add-form');
  }
  if (STEP === 'create') {
    await page.goto('/suppliers'); await page.waitForTimeout(10000);
    if ((await text(page)).includes(NAME)) throw new Error('supplier already exists');
    await page.locator('main').getByRole('button', { name: /^Add/ }).first().click(); await page.waitForTimeout(6000);
    const pick = async (label, typed, opt) => { const i = page.locator('input[type=text]:visible').filter({ hasNot: page.locator('xpath=self::*[@disabled]') }).nth(label); await i.click(); await i.fill(typed); await page.getByRole('option', { name: opt }).first().click({ timeout: 30000 }); };
    await page.getByRole('textbox', { name: /^Name/ }).locator('visible=true').first().fill(NAME);
    await pick(2, 'Dubai', /^Dubai/);
    await page.getByRole('button', { name: 'Approved', exact: true }).click();
    await pick(3, 'AED', /AED/);
    await page.getByText('Yacht Charter', { exact: true }).click();
    await page.waitForTimeout(1000); await shot('create-filled');
    await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(10000);
    console.log('AFTER', page.url(), (await text(page)).slice(0, 1500)); await shot('created');
  }
  if (STEP === 'usd') {
    await page.goto('/suppliers/409/financials'); await page.waitForTimeout(10000);
    if (!(await page.getByRole('button', { name: 'Remove USD' }).count())) {
      await page.getByRole('button', { name: /Add currency$/i }).last().click();
      const d = page.getByRole('dialog').last();
      await d.getByPlaceholder('Select a currency').fill('USD');
      await page.getByRole('option', { name: /USD/ }).first().click();
      await d.getByPlaceholder('Number of days').fill('30');
      await d.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(6000);
    }
    console.log('FINANCIALS', (await text(page)).slice(-900)); await shot('usd');
    await page.goto('/suppliers/409/products'); await page.waitForTimeout(9000);
    console.log('PRODUCTS', (await text(page)).slice(-700)); console.log('BUTTONS', JSON.stringify(await buttons(page)));
    const add = page.locator('main').getByRole('button', { name: /^Add/ }).last(); await add.click(); await page.waitForTimeout(5000);
    console.log('ADD PRODUCT FORM', (await text(page, '[role=dialog]:visible, main')).slice(-2000)); console.log('FIELDS', await fields('[role=dialog]')); await shot('add-product');
  }
  const CN = 'Al Bahar Sunset Cruises 2026-27 USD';
  const contractList = async () => { await page.goto('/suppliers/409/products'); await page.waitForTimeout(9000); await page.locator('main').getByRole('tab', { name: /^Contract/ }).or(page.locator('main').getByRole('button', { name: /^Contract$/ })).first().click(); await page.waitForTimeout(6000); return page.locator('main tbody tr', { hasText: CN }).first(); };
  if (STEP === 'approve') {
    const row = await contractList(); console.log('ROW', (await row.innerText()).replace(/s+/g, ' '));
    console.log('ROW BUTTONS', JSON.stringify(await row.locator('button').evaluateAll(b => b.map(x => x.getAttribute('aria-label') || x.innerText))));
    await row.getByRole('button', { name: new RegExp('^Approve') }).first().click(); await page.waitForTimeout(3000);
    const cd = page.getByRole('dialog').last();
    if (await cd.isVisible().catch(() => false)) { console.log('CONFIRM', (await cd.innerText()).replace(/s+/g, ' ').slice(0, 400)); await cd.getByRole('button', { name: /Approve|Yes|Confirm/ }).last().click(); await page.waitForTimeout(6000); }
    const row2 = await contractList(); console.log('ROW AFTER', (await row2.innerText()).replace(/s+/g, ' ')); await shot('approved');
  }
  if (STEP === 'remove') {
    await page.goto('/suppliers/409/financials'); await page.waitForTimeout(10000);
    await page.getByRole('button', { name: 'Remove USD' }).click(); await page.waitForTimeout(3000);
    const d = page.getByRole('dialog').last(); console.log('POPUP', (await d.innerText()).replace(/s+/g, ' ')); await shot('remove-popup');
    await d.getByRole('button', { name: 'Remove anyway' }).click(); await page.waitForTimeout(8000);
    console.log('FINANCIALS AFTER', (await text(page)).split('Currencies and payment')[1]?.slice(0, 400));
    const row = await contractList(); console.log('CONTRACT ROW AFTER REMOVE', (await row.innerText()).replace(/s+/g, ' ')); await shot('after-remove');
  }
} finally { console.log('LOG', JSON.stringify(log.filter(x => /SENT|BLOCKED/.test(x)).slice(0, 10))); await browser.close(); }
