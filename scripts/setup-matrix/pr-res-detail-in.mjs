// READ ONLY: ERP reservation -> Itinerary -> hotel line "Product detail" dialog (Booking / Price / Itinerary tabs) + Pricing tab + Summary margin. usage: node pr-res-detail.mjs <id> <TAG>
import { session, shot, clean } from './lib.mjs'; import fs from 'fs';
const [ID, TAG] = process.argv.slice(2); const vis = l => l.filter({ visible: true });
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1600, height: 1500 });
const main = () => vis(page.locator('main')).last(); const out = { ID };
try {
  await page.goto(`/reservations/${ID}`); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  await vis(page.getByRole('tab', { name: /^Pricing/ })).first().click(); await page.waitForTimeout(3500);
  const pt = clean(await main().innerText()); out.pricing = pt.slice(pt.lastIndexOf('Pricing')).slice(0, 1500); await shot(page, TAG + '-pricing');
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(4000);
  const row = vis(main().locator('tr').filter({ hasText: /· \d+N/ })).first();
  out.row = clean(await row.innerText());
  await row.getByRole('button', { name: /^Product detail for/ }).click(); await page.waitForTimeout(4000);
  const d = vis(page.locator('[role=dialog]')).last();
  for (const t of ['Booking Detail', 'Price Detail', 'Itinerary Details']) {
    const tb = vis(d.getByText(t, { exact: true })).first(); if (await tb.count()) { await tb.click(); await page.waitForTimeout(2500); }
    out[t] = clean(await d.innerText()).slice(0, 2500); out[t + " inputs"] = await d.evaluate(el => [...el.querySelectorAll("input,textarea,[role=combobox]")].filter(i => i.offsetParent).map(i => (i.getAttribute("aria-label") || i.name || i.closest("label,div")?.innerText?.split("\n")[0] || "?").slice(0, 30) + "=" + (i.value ?? i.innerText)).join(" ; ")); await shot(page, TAG + '-pd-' + t.replace(/\W+/g, ''));
  }
} catch (e) { out.error = String(e).slice(0, 300); }
fs.writeFileSync(`scratch/mx27/pr/${TAG}-detail.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); await browser.close();
