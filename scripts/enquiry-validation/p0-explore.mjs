// READ-ONLY look at the Enquiries screens on DMC (saves blocked by probe-lib).
import { open, text, buttons } from '../lib/probe-lib.mjs';
import fs from 'fs';
const S = 'reports/Enquiry-Validation/shots/'; const out = {}; const log = [];
const { browser, page } = await open({ log }); page.setDefaultTimeout(40000);
const apiLog = [];
page.on('response', async r => { if (/crm\/enquir|enquir/i.test(r.url()) && r.request().method() === 'GET') apiLog.push(r.url().replace(/^https:\/\/[^/]+/, '')); });
await page.goto('/enquiries'); await page.waitForTimeout(9000); console.log('at', page.url()); await page.waitForLoadState('networkidle').catch(()=>{});
out.url = page.url(); out.list = await text(page); out.buttons = await buttons(page);
await page.screenshot({ path: S + 'p0-list.png', fullPage: true });
// tabs
out.tabs = (await page.getByRole('tab').allInnerTexts()).map(s => s.replace(/\s+/g, ' '));
await page.getByRole('tab', { name: /^All/ }).click().catch(() => {}); await page.waitForTimeout(4000);
out.allList = await text(page); await page.screenshot({ path: S + 'p0-list-all.png', fullPage: true });
// open first row
const row = page.locator('main tbody tr').first();
if (await row.count()) { await row.click(); await page.waitForTimeout(6000); out.detailUrl = page.url(); out.detail = await text(page, 'body'); out.detailButtons = await buttons(page, 'body');
  await page.screenshot({ path: S + 'p0-detail.png', fullPage: true }); }
// new enquiry form
await page.goto('/enquiries'); await page.waitForTimeout(8000);
await page.getByRole('button', { name: /New enquiry/i }).first().click().catch(e => out.newErr = e.message.slice(0, 100)); await page.waitForTimeout(4000);
const dlg = page.locator('[role=dialog]').last();
out.form = await dlg.innerText().catch(() => ''); out.formInputs = await dlg.locator('input,textarea,[role=combobox],select').evaluateAll(els => els.map(e => `${e.tagName}|${e.getAttribute('type')}|${e.getAttribute('placeholder')}|${e.getAttribute('name')}|${e.getAttribute('aria-label')}`)).catch(() => []);
await page.screenshot({ path: S + 'p0-new-form.png', fullPage: true });
out.api = [...new Set(apiLog)]; out.blocked = log;
fs.writeFileSync('scratch/enq23/p0-explore.json', JSON.stringify(out, null, 1));
await browser.close();
console.log(out.url, '\nTABS', out.tabs, '\nBTN', out.buttons, '\nDETAIL', out.detailUrl, '\nDBTN', out.detailButtons, '\nAPI', out.api);
