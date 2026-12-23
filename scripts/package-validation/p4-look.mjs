// Look as a user: reservation 830 (from Static package) summary / itinerary / documents; package list widths; Bundles; Upgrades & Alternates of 105.
// Writes allowed only for document render (POST) - nothing is saved by this script's clicks except renders.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true });
const out = { saves: [] };
page.on('request', r => { const m = r.method(); if (m !== 'GET' && /runasp/.test(r.url()) && !/hubs|ai\/|auth\/|documents\/render|preview/.test(r.url())) out.saves.push(`${m} ${r.url()}`); });
const mainText = async () => clean(await vis(page.locator('main')).last().innerText());
try {
  await page.goto('/reservations/830'); await vis(page.getByRole('tab', { name: /^Summary/ })).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(4000);
  let t = await mainText(); out.resHeader = t.slice(t.lastIndexOf('000830'), t.lastIndexOf('000830') + 300); out.summary = t.slice(t.lastIndexOf('Summary'), t.lastIndexOf('Summary') + 1800); await shot(page, 'p4-830-summary');
  await vis(page.getByRole('tab', { name: /^Itinerary/ })).first().click(); await page.waitForTimeout(3500); t = await mainText(); out.itinerary = t.slice(t.lastIndexOf('DATE'), t.lastIndexOf('DATE') + 1600); await shot(page, 'p4-830-itinerary');
  await vis(page.getByRole('tab', { name: /^Pricing/ })).first().click(); await page.waitForTimeout(3500); t = await mainText(); out.pricing = t.slice(t.lastIndexOf('Pricing'), t.lastIndexOf('Pricing') + 1500); await shot(page, 'p4-830-pricing');
  // itinerary document
  await vis(page.getByRole('button', { name: 'Documents' })).first().click(); await page.waitForTimeout(2500);
  const d = vis(page.locator('[role=dialog]')).last(); await d.getByRole('button', { name: 'View' }).first().click().catch(() => {}); await page.waitForTimeout(9000);
  const pages = browser.contexts()[0].pages(); const docPage = pages[pages.length - 1];
  out.docText = clean(await (docPage !== page ? docPage.locator('body') : vis(page.locator('[role=dialog]')).last()).innerText().catch(() => '')).slice(0, 2500);
  await (docPage !== page ? docPage : page).screenshot({ path: 'reports/Package-Validation/shots/p4-830-itinerary-doc.png', fullPage: true }).catch(() => {});
  if (docPage !== page) await docPage.close(); await page.keyboard.press('Escape');
  // package list widths
  await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  for (const w of [1366, 1920]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(2000); await shot(page, `p4-list-${w}`, false);
    out['cut' + w] = await vis(page.locator('main tbody tr')).evaluateAll(trs => trs.slice(0, 10).flatMap(tr => [...tr.querySelectorAll('td')].filter(td => [td, ...td.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 2)).map(td => td.innerText.trim().slice(0, 60)))); }
  await page.setViewportSize({ width: 1500, height: 1300 });
  out.columnsHidden = await vis(page.getByRole('button', { name: /^Columns/ })).first().innerText();
  await vis(page.getByRole('button', { name: /^Columns/ })).first().click(); await page.waitForTimeout(1200); out.columnsMenu = (await vis(page.locator('[role=menu], [role=presentation] li, [role=dialog]')).allInnerTexts()).map(clean).join(' | ').slice(0, 600); await page.keyboard.press('Escape');
  // bundles
  await vis(page.getByRole('tab', { name: 'Bundles' })).first().click(); await page.waitForTimeout(3500); t = await mainText(); out.bundles = t.slice(t.lastIndexOf('Bundles'), t.lastIndexOf('Bundles') + 900);
  await vis(page.getByRole('button', { name: /^Add Bundle/ })).first().click(); await page.waitForTimeout(3500); out.addBundle = (await mainText()).slice(-1800); await shot(page, 'p4-add-bundle');
  out.bundleFields = await vis(page.locator('main input, main textarea, [role=dialog] input')).evaluateAll(e => e.map(x => (x.closest('.MuiFormControl-root')?.querySelector('label')?.innerText || x.placeholder || x.getAttribute('aria-label') || '') + '[' + x.type + ']').filter(s => !/^\[checkbox\]|Inactive|^Active/.test(s)));
  // upgrades / alternates of 105
  await page.goto('/packages/105/upgrades'); await page.waitForTimeout(8000); t = await mainText(); out.upgrades105 = t.slice(t.indexOf('Upgrades\n'), t.indexOf('Upgrades\n') + 1400); await shot(page, 'p4-105-upgrades');
  await page.goto('/packages/105/alternates'); await page.waitForTimeout(8000); t = await mainText(); out.alternates105 = t.slice(t.indexOf('Hotels'), t.indexOf('Hotels') + 700);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p4-error'); }
fs.writeFileSync('scratch/pkg23/p4.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 14000));
await browser.close();
