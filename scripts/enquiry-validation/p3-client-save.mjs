// ENQ-000030 > Create Client > Add Agent page: fill the required fields like a user and Save. Then back to the enquiry.
import { session, shot, rec, toast, clean, pick } from './lib.mjs';
import fs from 'fs';
const { browser, page, log, api } = await session();
const vis = l => l.filter({ visible: true }); const out = {};
const near = lbl => vis(page.getByText(lbl, { exact: true })).first().locator('xpath=following::input[1]');
try {
  await page.goto('/enquiries'); await page.waitForTimeout(9000);
  await vis(page.getByRole('tab', { name: /^All/ })).first().click(); await page.waitForTimeout(4000);
  await vis(page.locator('tbody tr')).filter({ hasText: 'ENQ-000030' }).first().click();
  await vis(page.getByRole('button').filter({ hasText: /^Create Client$/ })).first().waitFor({ timeout: 90000 });
  await vis(page.getByRole('button').filter({ hasText: /^Create Client$/ })).first().click(); await page.waitForTimeout(8000);
  out.prefill = await page.locator('main input').evaluateAll(els => els.map(e => `${e.getAttribute('placeholder')}=${e.value}`));
  await page.getByPlaceholder('Enter email').first().fill('rohan.mehta@example.invalid');
  await pick(page, page.getByPlaceholder('Search exchange types').first(), '', /./);
  out.exch = await page.getByPlaceholder('Search exchange types').first().inputValue();
  await pick(page, page.getByPlaceholder('Search countries').first(), 'India', /^India$/);
  await page.waitForTimeout(1500);
  await pick(page, page.getByPlaceholder('Search states').first(), 'Maharashtra', /Maharashtra/).catch(e => out.stateErr = e.message.slice(0, 120));
  await page.waitForTimeout(1500);
  await pick(page, page.getByPlaceholder('Search cities').first(), 'Mumbai', /Mumbai/).catch(e => out.cityErr = e.message.slice(0, 120));
  await pick(page, page.getByPlaceholder('Search countries').nth(1), 'India', /^India$/).catch(e => out.natErr = e.message.slice(0, 120));
  await pick(page, page.getByPlaceholder('Search users').first(), '', /Amrat/);
  await pick(page, page.getByPlaceholder('Select a currency').first(), '', /^UAE Dirham/);
  await page.waitForTimeout(800); await shot(page, 'p3-client-form-filled');
  out.form = clean(await page.locator('main').innerText()).slice(0, 1500);
  const n0 = api.length;
  await vis(page.getByRole('button', { name: 'Save', exact: true })).first().click(); await page.waitForTimeout(9000);
  out.toast = await toast(page); out.url = page.url();
  out.calls = api.slice(n0).map(c => `${c.m} ${c.url} ${c.status} ${c.res.slice(0, 500)}`);
  const post = api.slice(n0).find(c => c.m === 'POST' && /\/agents$/.test(c.url) && c.status < 300);
  if (post) { const j = JSON.parse(post.res); rec({ type: 'agent (client from ENQ-000030)', id: j.id ?? j.data?.id, code: j.code ?? j.agentCode, name: 'Rohan Mehta' }); }
  await shot(page, 'p3-client-after-save');
  out.after = clean(await page.locator('body').innerText()).slice(0, 1500);
} catch (e) { out.error = e.message.slice(0, 400); await shot(page, 'p3-client-error'); }
fs.writeFileSync('scratch/enq23/p3-client-save.json', JSON.stringify({ ...out, api }, null, 1));
console.log(JSON.stringify({ ...out, form: undefined, after: out.after?.slice(0, 600) }, null, 1)); await browser.close();
