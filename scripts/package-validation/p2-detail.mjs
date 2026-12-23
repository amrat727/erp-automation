// Usage: ID=104 [PUBLISH=1|UNPUBLISH=1] node ... - read a package's tabs as a user; optionally Publish / Unpublish it.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { ID, PUBLISH, UNPUBLISH } = process.env; const W = PUBLISH === '1' || UNPUBLISH === '1';
const { browser, page } = await session({ allowWrites: W }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = { ID, saves: [] };
page.on('response', async r => { const m = r.request().method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\//.test(r.url())) out.saves.push(`${m} ${r.url().replace(/^.*\.net/, '')} ${r.status()} ${(await r.text().catch(() => '')).slice(0, 300)}`); });
try {
  await page.goto('/packages/' + ID); await page.waitForTimeout(9000);
  const body = async () => { const t = clean(await vis(page.locator('main')).last().innerText()); const i = t.indexOf('Overview\nServices'); return t.slice(i >= 0 ? i : 0); };
  if (W) { const b = vis(page.getByRole('button', { name: PUBLISH === '1' ? 'Publish' : 'Unpublish', exact: true })).first(); await b.click(); await page.waitForTimeout(2500);
    const d = vis(page.locator('[role=dialog]')).last(); if (await d.count()) { out.dialog = clean(await d.innerText()).slice(0, 800); await shot(page, `p2-${ID}-${PUBLISH === '1' ? 'publish' : 'unpublish'}-dialog`); await vis(d.getByRole('button', { name: /^Yes|^Publish|^Unpublish/ })).last().click(); await page.waitForTimeout(4000); }
    out.toast = (await vis(page.locator('[role=alert]')).allInnerTexts()).map(clean).join(' | '); }
  for (const t of (await vis(page.getByRole('tab')).allInnerTexts()).map(clean).filter(x => /^(Overview|Services|Highlights|Upgrades|Alternates|Policies)/.test(x))) {
    await vis(page.getByRole('tab', { name: t })).first().click(); await page.waitForTimeout(3000); out[t] = (await body()).slice(0, 2200); await shot(page, `p2-${ID}-${t.replace(/\W+/g, '_')}`); }
  out.headerButtons = (await vis(page.locator('main').last().getByRole('button')).allInnerTexts()).map(clean).filter(Boolean).slice(0, 30);
} catch (e) { out.error = String(e).slice(0, 300); await shot(page, `p2-${ID}-error`); }
fs.writeFileSync(`scratch/pkg23/p2-${ID}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 9000));
await browser.close();
