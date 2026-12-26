// READ ONLY: ERP reservation screen - every tab's text + screenshots; expands the hotel line if possible. usage: node pr-res-read.mjs <reservationId> <TAG>
import { session, shot, clean } from './lib.mjs'; import fs from 'fs';
const [ID, TAG] = process.argv.slice(2); const vis = l => l.filter({ visible: true });
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1600, height: 1500 });
const out = { ID, tabs: {} };
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  const tabs = await vis(page.locator('main').last().getByRole('tab')).allInnerTexts(); out.tabNames = tabs;
  for (const t of tabs) { if (!t.trim()) continue; await vis(page.getByRole('tab', { name: t, exact: true })).first().click().catch(() => {}); await page.waitForTimeout(3500);
    // try to open line details
    const more = vis(page.locator('main').last().getByRole('button', { name: /View|Details|Expand|Open/i })); if (/Itinerary|Services/i.test(t) && await more.count()) { await more.first().click().catch(() => {}); await page.waitForTimeout(2500); }
    out.tabs[t] = clean(await vis(page.locator('main')).last().innerText()).slice(0, 6000);
    const dr = vis(page.locator('.MuiDrawer-paper, [role=dialog]')); if (await dr.count()) { out.tabs[t + ' (panel)'] = clean(await dr.last().innerText()).slice(0, 4000); await page.keyboard.press('Escape'); }
    await shot(page, `${TAG}-${t.replace(/\W+/g, '')}`); }
} catch (e) { out.error = String(e).slice(0, 300); }
fs.writeFileSync(`scratch/mx27/pr/${TAG}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify({ tabs: out.tabNames, error: out.error })); await browser.close();
