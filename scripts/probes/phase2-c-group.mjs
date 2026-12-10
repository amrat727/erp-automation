// Phase 2 C (10 Dec 2026, DMC, approved): restriction group "Sales Executive – Sell only" (KAN-204 pricing access).
//   node scripts/probes/phase2-c-group.mjs look            -> read the Restriction Groups list / Add Group dialog (nothing saved)
//   node scripts/probes/phase2-c-group.mjs create --write  -> create the group, then Show Cost OFF, Edit Sell OFF (Show Sell stays ON), save
import { open, text, buttons } from '../lib/probe-lib.mjs';
const STEP = process.argv[2] || 'look', WRITE = process.argv.includes('--write');
const NAME = 'Sales Executive – Sell only', SH = process.env.SHOTS || '.';
const log = []; const { browser, page } = await open({ log, allowWrites: WRITE });
const shot = n => page.screenshot({ path: `${SH}/C-${n}.png`, fullPage: true });
try {
  await page.goto('/restrictions'); await page.waitForTimeout(10000);
  console.log('LIST', (await text(page)).slice(0, 1500));
  console.log('BUTTONS', JSON.stringify(await buttons(page)));
  if (STEP === 'look') {
    await page.getByRole('button', { name: 'Add Group' }).click({ timeout: 60000 }); await page.waitForTimeout(2500);
    console.log('DIALOG', (await text(page, '[role=dialog]')).slice(0, 1500));
    await shot('add-dialog');
  }
  if (STEP === 'create') {
    if ((await text(page)).includes(NAME)) { await page.getByText(NAME, { exact: true }).first().click(); await page.waitForTimeout(6000); }
    else {
      await page.getByRole('button', { name: 'Add Group' }).click({ timeout: 60000 }); await page.waitForTimeout(2500);
      const d = page.getByRole('dialog').last();
      await d.locator('input').first().fill(NAME);
      await d.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(8000);
      console.log('AFTER SAVE', page.url());
      if (!/restrictions\/\d+/.test(page.url())) { await page.goto('/restrictions'); await page.waitForTimeout(8000); await page.getByText(NAME, { exact: true }).first().click(); await page.waitForTimeout(8000); }
    }
    const t = await text(page); console.log('EDITOR', page.url(), t.slice(0, 2500));
    console.log('SWITCHES', JSON.stringify(await page.locator('main input[type=checkbox]').evaluateAll(els => els.slice(0, 12).map(e => `${e.closest('label, tr, li, div')?.innerText?.replace(/\s+/g, ' ').slice(0, 60)}=${e.checked}`))));
    await shot('group-created');
  }
} finally { console.log('WRITES', JSON.stringify(log.filter(x => /SENT|BLOCKED|RESP/.test(x)).slice(0, 20))); await browser.close(); }
