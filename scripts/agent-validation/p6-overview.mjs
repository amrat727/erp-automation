// Agent ID > Overview > Edit: apply EDIT json {status, name, email, manager, exch, city...}; Save; capture messages + calls. SAVE=0 blocks.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832; const SAVE = process.env.SAVE !== '0'; const E = JSON.parse(process.env.EDIT || '{}'); const TAG = process.env.TAG || 'ov';
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = { edit: E, saves: [] };
page.on('request', q => { if (q.method() !== 'GET' && /runasp/.test(q.url())) (out.requests ||= []).push(q.method() + ' ' + q.url().replace(/^.*\.net/, '')); });
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 400)}`); });
const main = () => vis(page.locator('main')).last();
const pick = async (ph, re, typed) => { const c = main().getByPlaceholder(ph, { exact: true }).first(); await c.click(); if (typed != null) { await c.fill(''); await page.keyboard.type(typed, { delay: 40 }); } await page.waitForTimeout(1500); out['opts ' + ph] = (await vis(page.getByRole('option')).allInnerTexts()).slice(0, 12); const o = vis(page.getByRole('option')).filter({ hasText: re }).first(); if (await o.count()) await o.click(); else { out['noOpt ' + ph] = String(re); await page.keyboard.press('Escape'); } await page.waitForTimeout(600); };
try {
  await page.goto(`/agents/${ID}/overview`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(2500);
  if (E.name != null) await main().locator('input[aria-label="Agent name"]').first().fill(E.name);
  if (E.email != null) await main().locator('input[aria-label="Email"]').first().fill(E.email);
  if (E.status) await pick('Select status', new RegExp('^' + E.status + '$'));
  if (E.manager) await pick('Account manager', new RegExp('^' + E.manager));
  if (E.exch) await pick('Select exchange type', new RegExp(E.exch));
  if (E.city) await pick('No city', new RegExp('^' + E.city), E.city.slice(0, 4));
  if (E.portal != null) { const sw = main().getByText('Portal access', { exact: true }).first().locator('xpath=following::input[@type="checkbox"][1]'); if ((await sw.isChecked()) !== E.portal) await sw.click({ force: true }); }
  await page.waitForTimeout(800); out.inlineErrors = (await vis(page.locator('.Mui-error')).allInnerTexts()).map(clean).filter(Boolean);
  await shot(page, `p6-${TAG}-filled`);
  if (process.env.CLICKSAVE && !SAVE) { const sb = vis(main().getByRole('button', { name: 'Save', exact: true })).last(); out.saveEnabled = await sb.isEnabled(); if (out.saveEnabled) await sb.click(); await page.waitForTimeout(3000); out.nameLen = (await main().locator('input[aria-label="Agent name"]').first().inputValue()).length; }
  if (SAVE) { await vis(main().getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(3500);
    const dlg = vis(page.locator('[role=dialog]')).last(); if (await dlg.count()) { out.dialog = clean(await dlg.innerText()).slice(0, 600); await shot(page, `p6-${TAG}-dialog`); if (process.env.CONFIRM) { await vis(dlg.getByRole('button', { name: new RegExp(process.env.CONFIRM) })).last().click(); await page.waitForTimeout(4000); } else await page.keyboard.press('Escape'); }
    await page.waitForTimeout(2500); }
  for (let k = 0; k < 20 && await vis(page.getByRole('button', { name: /Saving/ })).count(); k++) await page.waitForTimeout(1500); out.stillSaving = await vis(page.getByRole('button', { name: /Saving/ })).count();
  out.messages = (await vis(page.locator('.Mui-error, [role=alert], .MuiAlert-message, .notistack-MuiContent, [class*=toast]')).allInnerTexts()).map(clean).filter(Boolean);
  out.header = clean(await main().innerText()).slice(0, 200); await shot(page, `p6-${TAG}-after`);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, `p6-${TAG}-error`); }
fs.writeFileSync(`scratch/agt23/p6-${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 5000));
await browser.close();
