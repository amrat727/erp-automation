// Agent ID > Access > Edit > "Can sign in as this agent": pick AGENTS (regex list) + reason; Save. SAVE=0 blocks.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 832; const SAVE = process.env.SAVE !== '0'; const AG = (process.env.AGENTS || 'Sahil Chauhan').split('|'); const REASON = process.env.REASON || '';
const { browser, page } = await session({ allowWrites: SAVE }); await page.setViewportSize({ width: 1500, height: 1500 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const out = { saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 500)}`); });
try {
  await page.goto(`/agents/${ID}/access`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).first().click(); await page.waitForTimeout(2500);
  const t0 = clean(await main().innerText()); const i0 = t0.indexOf('Login on behalf'); out.sectionBefore = t0.slice(i0, i0 + 500);
  const sel = main().getByPlaceholder('Select agents').first(); await sel.click(); await page.waitForTimeout(1800);
  out.agentOptions = (await vis(page.getByRole('option')).allInnerTexts()).map(clean).slice(0, 80); out.optionCount = out.agentOptions.length;
  for (const a of AG) { const o = vis(page.getByRole('option')).filter({ hasText: new RegExp(a) }).first(); if (await o.count()) { await o.click(); await page.waitForTimeout(600); } else (out.notFound ||= []).push(a); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  if (REASON) await main().getByPlaceholder('Enter the reason').fill(REASON);
  await shot(page, 'p11-onbehalf-filled');
  if (process.env.CLICKSAVE || SAVE) { await vis(main().getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(5000);
    for (let k = 0; k < 15 && await vis(page.getByRole('button', { name: /Saving/ })).count(); k++) await page.waitForTimeout(1500); }
  out.errors = (await vis(page.locator('.Mui-error, [role=alert]')).allInnerTexts()).map(clean).filter(Boolean);
  const t = clean(await main().innerText()); const i = t.indexOf('Login on behalf'); out.after = t.slice(i, i + 600); await shot(page, 'p11-onbehalf-after');
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p11-error'); }
fs.writeFileSync('scratch/agt23/p11.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 5000));
await browser.close();
