// READ-ONLY (10 Dec 2026, DMC): KAN-206 Portal CMS > Documents open as journey-strip screens (breadcrumbs), not popups.
// Opens two documents and a header, types in one field (never saved; every save is blocked), checks the change survives
// switching, then closes with x -> "Discard unsaved changes?" -> Discard.   SHOTS=<folder> node scripts/probes/val10dec-cms-journey.mjs
import { open } from '../lib/probe-lib.mjs';
const SHOTS = process.env.SHOTS || '.';
const log = [];
const { browser, page } = await open({ log });
page.setDefaultTimeout(30000);
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
const shot = n => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: false });
const crumbs = async () => JSON.stringify((await page.locator('main').locator('xpath=.//*[contains(@class,"Breadcrumb") or contains(@class,"breadcrumb") or @role="tablist"]').first().innerText().catch(() => '')).split('\n').map(clean).filter(Boolean));
try {
  await page.goto('/portal-cms/documents'); await page.locator('main tbody tr').first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
  const rows = page.locator('main tbody tr');
  console.log('rows:', JSON.stringify((await rows.allInnerTexts()).map(clean).slice(0, 6)));
  // open the first two documents with their row action (Edit / Customise / click)
  for (const i of [0, 1]) {
    if (i > 0) { await page.mouse.click(262, 70); await page.waitForTimeout(2500); }   // the ☰ crumb goes back to the list, keeping the open screens
    await rows.first().waitFor({ timeout: 60000 }); await page.waitForTimeout(1500);
    const r = rows.nth(i);
    const btn = r.getByRole('button', { name: /^(Edit|Customise|Customize|Open)$/i }).first();
    if (await btn.count()) await btn.click(); else await r.click();
    await page.waitForTimeout(4000);
    console.log(`after opening row ${i}: url ${page.url()} | dialogs ${await page.locator('[role=dialog]:visible').count()} | crumbs ${await crumbs()}`);
    await shot(`KAN-206-open-${i}`);
  }
  const closeAll = page.getByRole('button', { name: 'Close All' }).filter({ visible: true });
  console.log('Close All visible:', await closeAll.count() > 0);
  const name = page.getByLabel(/^Name/).filter({ visible: true }).first();
  if (await name.count()) {
    const before = await name.inputValue(); await name.fill(before + ' (draft)');
    console.log('typed name; breadcrumbs now:', await crumbs());
    await shot('KAN-206-renamed');
    // close the current tab: x on the active breadcrumb
    const x = page.getByText(await name.inputValue(), { exact: true }).first().locator('xpath=following-sibling::*[1]');
    await x.click().catch(() => {}); await page.waitForTimeout(1500);
    const dlg = page.locator('[role=dialog]:visible');
    console.log('on x with unsaved changes:', clean(await dlg.innerText().catch(() => 'no dialog')).slice(0, 200));
    await shot('KAN-206-discard');
    await dlg.getByRole('button', { name: /^Discard/i }).click().catch(() => {});
  }
} catch (e) { console.log('ERROR', String(e).split('\n')[0]); await shot('KAN-206-error').catch(() => {}); }
console.log('blocked/sent writes:', JSON.stringify(log));
await browser.close();
