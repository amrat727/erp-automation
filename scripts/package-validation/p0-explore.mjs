// READ-ONLY: Package list, Bundles, Add Package form (every tab), an existing package's tabs. Saves blocked.
import { session, shot, clean } from './lib.mjs';
import fs from 'fs';
const { browser, page } = await session({ allowWrites: false }); await page.setViewportSize({ width: 1500, height: 1000 });
const vis = l => l.filter({ visible: true });
const out = {};
const dump = async k => {
  const m = vis(page.locator('main')).last();
  out[k] = { url: page.url(), tabs: (await vis(page.getByRole('tab')).allInnerTexts()).map(clean),
    labels: [...new Set((await vis(m.locator('label, .MuiFormLabel-root')).allInnerTexts()).map(clean).filter(Boolean))],
    inputs: await vis(m.locator('input, textarea')).evaluateAll(e => e.map(x => [x.type, x.name, x.placeholder || x.getAttribute('aria-label') || '', x.value].join('|'))),
    buttons: [...new Set((await vis(m.getByRole('button')).allInnerTexts()).map(clean).filter(Boolean))].slice(0, 60),
    text: clean(await m.innerText()).slice(0, 3500) };
  await shot(page, 'p0-' + k);
};
try {
  await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  out.listHeaders = (await vis(page.locator('main thead th')).allInnerTexts()).map(clean);
  out.listRows = (await vis(page.locator('main tbody tr')).allInnerTexts()).slice(0, 12).map(t => t.replace(/\s+/g, ' '));
  await dump('list');
  for (const t of (await vis(page.getByRole('tab')).allInnerTexts()).map(clean).slice(1)) { await vis(page.getByRole('tab', { name: t })).first().click(); await page.waitForTimeout(3000); await dump('list-tab-' + t.replace(/\W+/g, '_')); }
  await page.goto('/packages'); await vis(page.locator('main tbody tr')).first().waitFor({ timeout: 120000 }); await page.waitForTimeout(2000);
  await vis(page.getByRole('button', { name: /^Add (Package|New)/ })).first().click(); await page.waitForTimeout(4000); await dump('add');
  for (const t of (await vis(page.getByRole('tab')).allInnerTexts()).map(clean)) { const tb = vis(page.getByRole('tab', { name: t })).first(); if (await tb.isDisabled()) { (out.disabledTabs ||= []).push(t); continue; } await tb.click(); await page.waitForTimeout(2500); await dump('add-tab-' + t.replace(/\W+/g, '_')); }
  for (const id of [90, 93]) { await page.goto('/packages/' + id); await page.waitForTimeout(8000); await dump('pkg' + id);
    for (const t of (await vis(page.getByRole('tab')).allInnerTexts()).map(clean)) { const tb = vis(page.getByRole('tab', { name: t })).first(); if (await tb.isDisabled()) continue; await tb.click(); await page.waitForTimeout(3000); await dump(`pkg${id}-tab-` + t.replace(/\W+/g, '_')); } }
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p0-error'); }
fs.writeFileSync('scratch/pkg23/p0.json', JSON.stringify(out, null, 1)); console.log(Object.keys(out).join(', '), out.error || '');
await browser.close();
